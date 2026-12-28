package handler

import (
	"bytes"
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/gin-gonic/gin"
	"github.com/hujinrun/flowspace/internal/auth"
)

const (
	quickCaptureParsingFeature  = "quick_capture_parsing"
	maxQuickCaptureTextRunes    = 2000
	maxQuickCaptureProjectCands = 100
)

var quickCaptureWeekdayNames = [...]string{"周日", "周一", "周二", "周三", "周四", "周五", "周六"}

type quickCaptureParseRequest struct {
	Text     string   `json:"text"`
	Projects []string `json:"projects,omitempty"`
}

type quickCaptureSchedulePatch struct {
	RecurrenceType string  `json:"recurrence_type"`
	WeeklyDays     []int   `json:"weekly_days,omitempty"`
	Interval       int     `json:"interval,omitempty"`
	TimingType     string  `json:"timing_type,omitempty"`
	StartsOn       string  `json:"starts_on,omitempty"`
	StartTime      string  `json:"start_time,omitempty"`
	EndTime        string  `json:"end_time,omitempty"`
}

type quickCaptureParseResult struct {
	Title     string                    `json:"title"`
	Priority  int                       `json:"priority"`
	Project   string                    `json:"project,omitempty"`
	Schedule  *quickCaptureSchedulePatch `json:"schedule,omitempty"`
	Ambiguous bool                      `json:"ambiguous"`
	Source    string                    `json:"source"`
}

type quickCaptureCapabilitiesResponse struct {
	Available bool   `json:"available"`
	Reason    string `json:"reason,omitempty"`
}

const quickCaptureParseSystemPrompt = "你是任务快速捕获解析器。把用户输入的自由文本解析为一个 JSON 对象，只输出 JSON 本身，不要输出其他文字、解释或代码块标记。\n" +
	"JSON 字段：title(string)、priority(整数 0-3)、project(string)、schedule(object 或 null)、ambiguous(boolean)。\n" +
	"schedule 字段：recurrence_type(\"none\"|\"daily\"|\"weekly\"|\"monthly\")、weekly_days(0-6 的整数数组，0=周日)、interval(正整数，重复间隔)、timing_type(\"unscheduled\"|\"date\"|\"time_block\")、starts_on(\"YYYY-MM-DD\")、start_time(\"HH:MM\")、end_time(\"HH:MM\")。\n" +
	"规则：\n" +
	"- title 是去掉时间表达、优先级标记和 #项目 标签后的任务标题；\n" +
	"- priority：0 普通、1 中、2 高、3 紧急；文本中独立出现的 ！！ 视为 2，！！！ 视为 3；\n" +
	"- project 只能是候选项目名称之一；没有明确匹配时为空字符串；\n" +
	"- 仅当文本包含明确的日期、时间或重复规则时才输出 schedule，否则为 null；相对日期（明天、后天、下周五等）按给定的“今天”换算；\n" +
	"- 当时间表达或重复规则存在多种合理解释时，ambiguous 为 true，同时给出你认为最合理的解析结果。"

// quickCaptureAIAvailable reports whether the current workspace may use
// Tier-2 (LLM) quick-capture parsing. The feature is default-off: a missing
// row, an error, or a disabled setting all mean "unavailable" with a reason.
func quickCaptureAIAvailable(c *gin.Context, chat WorkspaceChatService) (bool, string) {
	if chat == nil {
		return false, "当前部署未接入 AI 服务，快速捕获使用本地规则解析。"
	}
	features, ok := chat.(WorkspaceAIFeatureService)
	if !ok {
		return false, "当前服务不支持按工作区启用快速捕获 AI 解析。"
	}
	identity, ok := auth.IdentityFromContext(c.Request.Context())
	if !ok {
		return false, "当前部署未接入 AI 服务，快速捕获使用本地规则解析。"
	}
	enabled, _, err := features.ResolveFeature(c.Request.Context(), identity.WorkspaceID, quickCaptureParsingFeature)
	if err != nil {
		return false, "当前工作区未启用快速捕获 AI 解析（quick_capture_parsing），默认使用本地规则解析。"
	}
	if !enabled {
		return false, "当前工作区未启用快速捕获 AI 解析（quick_capture_parsing），默认使用本地规则解析。"
	}
	return true, ""
}

// QuickCaptureParseCapabilities reports whether Tier-2 AI parsing is available
// for the current workspace. It never fails the request; unavailability is
// data, surfaced via the reason field.
func QuickCaptureParseCapabilities(chat WorkspaceChatService) gin.HandlerFunc {
	return func(c *gin.Context) {
		available, reason := quickCaptureAIAvailable(c, chat)
		success(c, quickCaptureCapabilitiesResponse{Available: available, Reason: reason})
	}
}

// QuickCaptureParseWithAI parses free-form quick-capture text with the
// workspace's LLM binding (Tier 2). It is only reachable when the
// quick_capture_parsing feature is enabled for the workspace; otherwise it
// returns 503 QUICK_CAPTURE_UNAVAILABLE and the client keeps Tier 1 output.
func QuickCaptureParseWithAI(chat WorkspaceChatService) gin.HandlerFunc {
	return func(c *gin.Context) {
		var req quickCaptureParseRequest
		if err := c.ShouldBindJSON(&req); err != nil {
			badRequest(c, "invalid request")
			return
		}
		text := strings.TrimSpace(req.Text)
		if text == "" {
			badRequest(c, "text is required")
			return
		}
		if utf8.RuneCountInString(text) > maxQuickCaptureTextRunes {
			badRequest(c, "text is too long")
			return
		}
		if available, reason := quickCaptureAIAvailable(c, chat); !available {
			errorResponse(c, http.StatusServiceUnavailable, "QUICK_CAPTURE_UNAVAILABLE", reason)
			return
		}
		identity, _ := auth.IdentityFromContext(c.Request.Context())
		generator := workspaceTextGenerator{service: chat, workspaceID: identity.WorkspaceID}
		raw, err := generator.Generate(
			c.Request.Context(),
			quickCaptureParseSystemPrompt,
			quickCaptureParseUserPrompt(text, req.Projects, time.Now()),
		)
		if err != nil {
			internalError(c, "AI quick-capture parsing failed")
			return
		}
		result, err := sanitizeQuickCaptureParseResult(raw, text, req.Projects)
		if err != nil {
			internalError(c, "AI quick-capture parsing failed")
			return
		}
		success(c, result)
	}
}

func quickCaptureParseUserPrompt(text string, projects []string, now time.Time) string {
	var builder strings.Builder
	builder.WriteString("今天是 ")
	builder.WriteString(now.Format("2006-01-02"))
	builder.WriteString("（")
	builder.WriteString(quickCaptureWeekdayNames[int(now.Weekday())])
	builder.WriteString("）。\n")
	if len(projects) > 0 {
		if len(projects) > maxQuickCaptureProjectCands {
			projects = projects[:maxQuickCaptureProjectCands]
		}
		builder.WriteString("候选项目名称：")
		builder.WriteString(strings.Join(projects, "、"))
		builder.WriteString("。\n")
	}
	builder.WriteString("请解析以下快速捕获文本：\n")
	builder.WriteString(text)
	return builder.String()
}

func sanitizeQuickCaptureParseResult(raw, fallbackTitle string, candidates []string) (quickCaptureParseResult, error) {
	output := strings.TrimSpace(raw)
	if strings.HasPrefix(output, "```json") && strings.HasSuffix(output, "```") {
		output = strings.TrimSpace(strings.TrimSuffix(strings.TrimPrefix(output, "```json"), "```"))
	}
	if len(output) > 256*1024 {
		return quickCaptureParseResult{}, errors.New("quick capture AI response too large")
	}
	var result quickCaptureParseResult
	decoder := json.NewDecoder(bytes.NewBufferString(output))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(&result); err != nil {
		return quickCaptureParseResult{}, err
	}

	title := strings.TrimSpace(result.Title)
	if title == "" {
		title = fallbackTitle
	}
	if runes := []rune(title); len(runes) > 500 {
		title = string(runes[:500])
	}
	result.Title = title

	if result.Priority < 0 {
		result.Priority = 0
	}
	if result.Priority > 3 {
		result.Priority = 3
	}

	result.Project = strings.TrimSpace(result.Project)
	if runes := []rune(result.Project); len(runes) > 200 {
		result.Project = string(runes[:200])
	}
	if result.Project != "" && len(candidates) > 0 && !containsQuickCaptureProject(candidates, result.Project) {
		result.Project = ""
	}

	result.Schedule = sanitizeQuickCaptureSchedule(result.Schedule)
	result.Source = "ai"
	return result, nil
}

func sanitizeQuickCaptureSchedule(schedule *quickCaptureSchedulePatch) *quickCaptureSchedulePatch {
	if schedule == nil {
		return nil
	}
	switch schedule.RecurrenceType {
	case "none", "daily", "weekly", "monthly":
	default:
		return nil
	}
	if schedule.Interval < 0 {
		schedule.Interval = 0
	}
	if len(schedule.WeeklyDays) > 7 {
		return nil
	}
	for _, day := range schedule.WeeklyDays {
		if day < 0 || day > 6 {
			return nil
		}
	}
	if schedule.TimingType != "" {
		switch schedule.TimingType {
		case "unscheduled", "date", "time_block":
		default:
			schedule.TimingType = ""
		}
	}
	schedule.StartsOn = strings.TrimSpace(schedule.StartsOn)
	if schedule.StartsOn != "" {
		if _, err := time.Parse("2006-01-02", schedule.StartsOn); err != nil {
			schedule.StartsOn = ""
		}
	}
	schedule.StartTime = sanitizeQuickCaptureClock(schedule.StartTime)
	schedule.EndTime = sanitizeQuickCaptureClock(schedule.EndTime)
	return schedule
}

func sanitizeQuickCaptureClock(value string) string {
	value = strings.TrimSpace(value)
	if value == "" {
		return ""
	}
	if _, err := time.Parse("15:04", value); err != nil {
		return ""
	}
	return value
}

func containsQuickCaptureProject(candidates []string, name string) bool {
	for _, candidate := range candidates {
		if strings.TrimSpace(candidate) == name {
			return true
		}
	}
	return false
}