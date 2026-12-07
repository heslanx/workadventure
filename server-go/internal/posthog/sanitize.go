package posthog

import (
	"reflect"
	"regexp"
	"strings"
)

//nolint:gosec // Regex pattern for redacting credential keys, not a hardcoded secret.
const credentialKey = `[\w-]*(?:token|password|secret|api[_-]?key|authorization|cookie)[\w-]*`

var (
	urlUserinfoPattern = regexp.MustCompile(`([A-Za-z][A-Za-z0-9+.-]*://)[^\s/?#"'\\<>\[\]{}|^` + "`" + `]+@`)
	// Keys appear quoted or, for JSON embedded in a string, with escaped quotes. The escaped-quote value must be tried
	// before the plain JSON string because both can follow an escaped key.
	quotedCredentialPattern = regexp.MustCompile(`(?i)("` + credentialKey + `\\?"\s*:\s*)` +
		`(?:\\"(?:\\\\\\"|\\\\|\\[^"\\]|[^\\"])*\\"|"(?:[^"\\]|\\.)*"|[^\s"\\,;&}\]\[]+)`)
	localPathPattern  = regexp.MustCompile(`(?:/Users/|/home/)[^\s:]+`)
	modulePathPattern = regexp.MustCompile(`[A-Za-z0-9._-]+(?:/[A-Za-z0-9._-]+){2,}`)
	urlQueryPattern   = regexp.MustCompile(`((?:https?://|/)[^\s?#]+)[?#][^\s]*`)
	headerPattern     = regexp.MustCompile(`(?i)\b(authorization|cookie)\s*[:=]\s*[^\r\n]*`)
	bearerPattern     = regexp.MustCompile(`(?i)\bBearer\s+[A-Za-z0-9._~+/=-]+`)
	jwtPattern        = regexp.MustCompile(`eyJ[\w-]*\.[\w-]*\.[\w-]*`)
	emailPattern      = regexp.MustCompile(`[\w.+-]+@[\w-]+(\.[\w-]+)+`)
	assignmentPattern = regexp.MustCompile(`(?i)\b[\w-]*(?:token|password|secret|api[_-]?key)[\w-]*\s*[:=]\s*[^\s,;&]+`)
)

// SanitizePostHogException projects exception properties onto the outbound privacy allow-list.
func SanitizePostHogException(properties map[string]any) map[string]any {
	if properties == nil {
		return nil
	}
	if _, isException := properties["$exception_list"]; !isException {
		return properties
	}
	out := make(map[string]any, 8)
	for _, key := range []string{"$exception_level", "service", "environment", "release", "trace_id", "entryPoint"} {
		if value, ok := properties[key].(string); ok {
			out[key] = redactDiagnostic(value)
		}
	}
	if value, ok := properties["$process_person_profile"].(bool); ok {
		out["$process_person_profile"] = value
	}
	if exceptions := projectList(properties["$exception_list"], projectException); exceptions != nil {
		out["$exception_list"] = exceptions
	}
	return out
}

func projectException(value any) map[string]any {
	input, ok := stringMap(value)
	if !ok {
		return nil
	}
	out := make(map[string]any, 4)
	for _, key := range []string{"type", "value"} {
		if text, ok := input[key].(string); ok {
			out[key] = redactDiagnostic(text)
		}
	}
	if mechanism, ok := input["mechanism"]; ok {
		if projected := projectMechanism(mechanism); projected != nil {
			out["mechanism"] = projected
		}
	}
	if stack, ok := input["stacktrace"]; ok {
		if projected := projectStacktrace(stack); projected != nil {
			out["stacktrace"] = projected
		}
	}
	return out
}

func projectMechanism(value any) map[string]any {
	input, ok := stringMap(value)
	if !ok {
		return nil
	}
	out := make(map[string]any, 7)
	for _, key := range []string{"type", "source"} {
		if text, ok := input[key].(string); ok {
			out[key] = redactDiagnostic(text)
		}
	}
	for _, key := range []string{"handled", "synthetic", "is_exception_group"} {
		if flag, ok := input[key].(bool); ok {
			out[key] = flag
		}
	}
	for _, key := range []string{"exception_id", "parent_id"} {
		if number, ok := input[key].(float64); ok {
			out[key] = number
		}
	}
	return out
}

func projectStacktrace(value any) map[string]any {
	input, ok := stringMap(value)
	if !ok {
		return nil
	}
	out := make(map[string]any, 2)
	if kind, ok := input["type"].(string); ok {
		out["type"] = redactDiagnostic(kind)
	}
	if frames := projectList(input["frames"], projectFrame); frames != nil {
		out["frames"] = frames
	}
	return out
}

func projectFrame(value any) map[string]any {
	input, ok := stringMap(value)
	if !ok {
		return nil
	}
	out := make(map[string]any, 9)
	for _, key := range []string{"filename", "function", "module", "platform", "chunk_id"} {
		if text, ok := input[key].(string); ok {
			out[key] = redactDiagnostic(text)
		}
	}
	for _, key := range []string{"lineno", "colno"} {
		switch number := input[key].(type) {
		case int:
			out[key] = number
		case float64:
			out[key] = number
		}
	}
	if inApp, ok := input["in_app"].(bool); ok {
		out["in_app"] = inApp
	}
	return out
}

func projectList(value any, project func(any) map[string]any) []any {
	list := reflect.ValueOf(value)
	if !list.IsValid() || list.Kind() != reflect.Slice && list.Kind() != reflect.Array {
		return nil
	}
	out := make([]any, 0, list.Len())
	for i := 0; i < list.Len(); i++ {
		if item := project(list.Index(i).Interface()); item != nil {
			out = append(out, item)
		}
	}
	return out
}

func stringMap(value any) (map[string]any, bool) {
	input, ok := value.(map[string]any)
	return input, ok
}

func redactDiagnostic(value string) string {
	value = urlUserinfoPattern.ReplaceAllString(value, "${1}[redacted]@")
	value = quotedCredentialPattern.ReplaceAllString(value, "${1}[redacted]")
	value = localPathPattern.ReplaceAllString(value, "[local-path]")
	value = modulePathPattern.ReplaceAllString(value, "[source-path]")
	value = urlQueryPattern.ReplaceAllString(value, "$1?[redacted]")
	value = headerPattern.ReplaceAllString(value, "$1: [redacted]")
	value = bearerPattern.ReplaceAllString(value, "Bearer [redacted]")
	value = jwtPattern.ReplaceAllString(value, "[jwt]")
	value = emailPattern.ReplaceAllString(value, "[email]")
	return assignmentPattern.ReplaceAllStringFunc(value, func(match string) string {
		if i := strings.IndexAny(match, ":="); i >= 0 {
			return match[:i+1] + "[redacted]"
		}
		return "[redacted]"
	})
}
