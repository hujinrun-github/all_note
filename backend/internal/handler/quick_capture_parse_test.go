package handler

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/hujinrun/flowspace/internal/auth"
)

type quickCaptureFakeChat struct {
	featureEnabled bool
	featureErr     error
	generateOut    string
	generateErr    error
	workspaceID    string
	calls          int
	lastSystem     string
	lastUser       string
}

func (f *quickCaptureFakeChat) Generate(_ context.Context, workspaceID, systemPrompt, userPrompt string) (string, error) {
	f.calls++
	f.workspaceID = workspaceID
	f.lastSystem = systemPrompt
	f.lastUser = userPrompt
	return f.generateOut, f.generateErr
}

func (f *quickCaptureFakeChat) ResolveFeature(_ context.Context, _, feature string) (bool, string, error) {
	if f.featureErr != nil {
		return false, "", f.featureErr
	}
	return f.featureEnabled, "error", nil
}

func newQuickCaptureTestRouter(chat WorkspaceChatService) *gin.Engine {
	gin.SetMode(gin.TestMode)
	router := gin.New()
	router.Use(func(c *gin.Context) {
		ctx := auth.ContextWithIdentity(c.Request.Context(), auth.RequestIdentity{UserID: "u1", WorkspaceID: "workspace-one"})
		c.Request = c.Request.WithContext(ctx)
		c.Next()
	})
	router.GET("/api/quick-capture/capabilities", QuickCaptureParseCapabilities(chat))
	router.POST("/api/quick-capture/parse", QuickCaptureParseWithAI(chat))
	return router
}

func quickCaptureGet(router *gin.Engine, path string) *httptest.ResponseRecorder {
	request := httptest.NewRequest(http.MethodGet, path, nil)
	response := httptest.NewRecorder()
	router.ServeHTTP(response, request)
	return response
}

func quickCapturePost(router *gin.Engine, body string) *httptest.ResponseRecorder {
	request := httptest.NewRequest(http.MethodPost, "/api/quick-capture/parse", strings.NewReader(body))
	request.Header.Set("Content-Type", "application/json")
	response := httptest.NewRecorder()
	router.ServeHTTP(response, request)
	return response
}

func decodeQuickCaptureData(t *testing.T, body []byte) map[string]any {
	t.Helper()
	var envelope struct {
		Data map[string]any `json:"data"`
	}
	if err := json.Unmarshal(body, &envelope); err != nil {
		t.Fatalf("decode response: %v (body=%s)", err, body)
	}
	return envelope.Data
}

func TestQuickCaptureCapabilitiesReflectsFeatureSetting(t *testing.T) {
	// No AI chat service at all: unavailable, never an error.
	response := quickCaptureGet(newQuickCaptureTestRouter(nil), "/api/quick-capture/capabilities")
	if response.Code != http.StatusOK {
		t.Fatalf("status = %d, want %d; body = %s", response.Code, http.StatusOK, response.Body.String())
	}
	data := decodeQuickCaptureData(t, response.Body.Bytes())
	if available, _ := data["available"].(bool); available {
		t.Fatalf("available = true, want false; body = %s", response.Body.String())
	}

	// Feature disabled for the workspace: unavailable with an operator-facing reason.
	chat := &quickCaptureFakeChat{featureEnabled: false}
	response = quickCaptureGet(newQuickCaptureTestRouter(chat), "/api/quick-capture/capabilities")
	if response.Code != http.StatusOK {
		t.Fatalf("status = %d, want %d; body = %s", response.Code, http.StatusOK, response.Body.String())
	}
	data = decodeQuickCaptureData(t, response.Body.Bytes())
	if available, _ := data["available"].(bool); available {
		t.Fatalf("available = true, want false; body = %s", response.Body.String())
	}
	reason, _ := data["reason"].(string)
	if !strings.Contains(reason, "quick_capture_parsing") {
		t.Fatalf("reason = %q, want it to mention quick_capture_parsing", reason)
	}

	// Feature error (missing row is the normal default-off state): unavailable.
	chat = &quickCaptureFakeChat{featureErr: errors.New("no such setting")}
	response = quickCaptureGet(newQuickCaptureTestRouter(chat), "/api/quick-capture/capabilities")
	data = decodeQuickCaptureData(t, response.Body.Bytes())
	if available, _ := data["available"].(bool); available {
		t.Fatalf("available = true, want false; body = %s", response.Body.String())
	}

	// Feature enabled: available.
	chat = &quickCaptureFakeChat{featureEnabled: true}
	response = quickCaptureGet(newQuickCaptureTestRouter(chat), "/api/quick-capture/capabilities")
	data = decodeQuickCaptureData(t, response.Body.Bytes())
	if available, _ := data["available"].(bool); !available {
		t.Fatalf("available = false, want true; body = %s", response.Body.String())
	}
}

func TestQuickCaptureParseRejectsWhenFeatureDisabled(t *testing.T) {
	chat := &quickCaptureFakeChat{featureEnabled: false}
	response := quickCapturePost(newQuickCaptureTestRouter(chat), `{"text":"明天下午3点 提交周报"}`)
	if response.Code != http.StatusServiceUnavailable {
		t.Fatalf("status = %d, want %d; body = %s", response.Code, http.StatusServiceUnavailable, response.Body.String())
	}
	if !strings.Contains(response.Body.String(), "QUICK_CAPTURE_UNAVAILABLE") {
		t.Fatalf("body = %s, want QUICK_CAPTURE_UNAVAILABLE", response.Body.String())
	}
	if chat.calls != 0 {
		t.Fatalf("LLM calls = %d, want 0", chat.calls)
	}
}

func TestQuickCaptureParseSanitizesAIOutput(t *testing.T) {
	chat := &quickCaptureFakeChat{featureEnabled: true, generateOut: "```json\n" +
		`{"title":"  提交周报  ","priority":9,"project":"日语学习","schedule":{"recurrence_type":"weekly","weekly_days":[1,3,5],"interval":1,"timing_type":"time_block","starts_on":"2026-12-29","start_time":"15:00","end_time":"17:00"},"ambiguous":false}` +
		"\n```"}
	response := quickCapturePost(newQuickCaptureTestRouter(chat), `{"text":"明天下午3点 !!#日语学习 提交周报","projects":["日语学习","跑步"]}`)
	if response.Code != http.StatusOK {
		t.Fatalf("status = %d, want %d; body = %s", response.Code, http.StatusOK, response.Body.String())
	}
	data := decodeQuickCaptureData(t, response.Body.Bytes())
	if title, _ := data["title"].(string); title != "提交周报" {
		t.Fatalf("title = %q, want 提交周报", title)
	}
	if priority, _ := data["priority"].(float64); priority != 3 {
		t.Fatalf("priority = %v, want 3 (clamped)", data["priority"])
	}
	if project, _ := data["project"].(string); project != "日语学习" {
		t.Fatalf("project = %q, want 日语学习", project)
	}
	schedule, _ := data["schedule"].(map[string]any)
	if schedule == nil {
		t.Fatalf("schedule missing; body = %s", response.Body.String())
	}
	if recurrence, _ := schedule["recurrence_type"].(string); recurrence != "weekly" {
		t.Fatalf("recurrence_type = %q, want weekly", recurrence)
	}
	if start, _ := schedule["start_time"].(string); start != "15:00" {
		t.Fatalf("start_time = %q, want 15:00", start)
	}
	if chat.workspaceID != "workspace-one" {
		t.Fatalf("workspaceID = %q, want workspace-one", chat.workspaceID)
	}
	if !strings.Contains(chat.lastUser, "候选项目名称：日语学习、跑步") {
		t.Fatalf("user prompt = %q, want candidate project list", chat.lastUser)
	}
	if source, _ := data["source"].(string); source != "ai" {
		t.Fatalf("source = %q, want ai", source)
	}
}

func TestQuickCaptureParseDropsInvalidAIOutput(t *testing.T) {
	// Unknown field: strict decoding rejects the whole payload.
	chat := &quickCaptureFakeChat{featureEnabled: true, generateOut: `{"title":"x","unexpected":1}`}
	response := quickCapturePost(newQuickCaptureTestRouter(chat), `{"text":"买牛奶"}`)
	if response.Code != http.StatusInternalServerError {
		t.Fatalf("status = %d, want %d; body = %s", response.Code, http.StatusInternalServerError, response.Body.String())
	}

	// Invalid recurrence type and non-candidate project are dropped, not passed through.
	chat = &quickCaptureFakeChat{featureEnabled: true, generateOut: `{"title":"买牛奶","priority":1,"project":"不存在的项目","schedule":{"recurrence_type":"yearly","timing_type":"whenever","starts_on":"2026-13-45","start_time":"25:99"}}`}
	response = quickCapturePost(newQuickCaptureTestRouter(chat), `{"text":"买牛奶","projects":["日语学习"]}`)
	if response.Code != http.StatusOK {
		t.Fatalf("status = %d, want %d; body = %s", response.Code, http.StatusOK, response.Body.String())
	}
	data := decodeQuickCaptureData(t, response.Body.Bytes())
	if project, _ := data["project"].(string); project != "" {
		t.Fatalf("project = %q, want empty (not a candidate)", project)
	}
	if schedule, ok := data["schedule"].(map[string]any); ok && schedule != nil {
		t.Fatalf("schedule = %#v, want nil (invalid recurrence)", schedule)
	}

	// LLM failure surfaces as 500; the client keeps the original text.
	chat = &quickCaptureFakeChat{featureEnabled: true, generateErr: errors.New("upstream down")}
	response = quickCapturePost(newQuickCaptureTestRouter(chat), `{"text":"买牛奶"}`)
	if response.Code != http.StatusInternalServerError {
		t.Fatalf("status = %d, want %d; body = %s", response.Code, http.StatusInternalServerError, response.Body.String())
	}
}

func TestQuickCaptureParseFallsBackToRawTextWhenTitleEmpty(t *testing.T) {
	chat := &quickCaptureFakeChat{featureEnabled: true, generateOut: `{"title":"","priority":0}`}
	response := quickCapturePost(newQuickCaptureTestRouter(chat), `{"text":"随便写点什么"}`)
	if response.Code != http.StatusOK {
		t.Fatalf("status = %d, want %d; body = %s", response.Code, http.StatusOK, response.Body.String())
	}
	data := decodeQuickCaptureData(t, response.Body.Bytes())
	if title, _ := data["title"].(string); title != "随便写点什么" {
		t.Fatalf("title = %q, want original text", title)
	}
}

func TestQuickCaptureParseRejectsEmptyAndOversizedText(t *testing.T) {
	chat := &quickCaptureFakeChat{featureEnabled: true}
	router := newQuickCaptureTestRouter(chat)
	for _, text := range []string{"   ", strings.Repeat("日", maxQuickCaptureTextRunes+1)} {
		body, _ := json.Marshal(map[string]string{"text": text})
		response := quickCapturePost(router, string(body))
		if response.Code != http.StatusBadRequest {
			t.Fatalf("status = %d, want %d; body = %s", response.Code, http.StatusBadRequest, response.Body.String())
		}
	}
	if chat.calls != 0 {
		t.Fatalf("LLM calls = %d, want 0", chat.calls)
	}
}