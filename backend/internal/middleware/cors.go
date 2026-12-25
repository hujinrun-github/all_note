package middleware

import (
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"

	"github.com/hujinrun/flowspace/internal/config"
)

// CORS builds the CORS middleware. When allowedOrigins is empty, the permissive
// localhost:5173 fallback only applies outside production: in production an
// empty allowlist fails closed and no Origin is echoed back.
func CORS(allowedOrigins []string, environment string) gin.HandlerFunc {
	allowed := allowedOriginSet(allowedOrigins, environment)
	return func(c *gin.Context) {
		origin := strings.TrimSpace(c.GetHeader("Origin"))
		if _, ok := allowed[origin]; ok {
			c.Header("Access-Control-Allow-Origin", origin)
			c.Header("Access-Control-Allow-Credentials", "true")
			c.Header("Vary", "Origin")
		}
		c.Header("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS")
		c.Header("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Audio-SHA256")
		c.Header("Access-Control-Max-Age", "86400")

		if c.Request.Method == http.MethodOptions {
			c.AbortWithStatus(http.StatusNoContent)
			return
		}
		c.Next()
	}
}

func allowedOriginSet(origins []string, environment string) map[string]struct{} {
	allowed := make(map[string]struct{}, len(origins))
	for _, origin := range origins {
		origin = strings.TrimSpace(origin)
		if origin != "" {
			allowed[origin] = struct{}{}
		}
	}
	if len(allowed) == 0 && !strings.EqualFold(environment, config.EnvironmentProduction) {
		allowed["http://localhost:5173"] = struct{}{}
	}
	return allowed
}
