package httpapi

import (
	"errors"
	"net/http"
	"net/url"
	"strings"
)

const profileImageFallback = "/static/images/konclui/icon-192x192.png"

var errOpenIDUnavailable = errors.New("OpenID is not configured")

func (api *API) profile(w http.ResponseWriter, r *http.Request) {
	values := r.URL.Query()["accessToken"]
	if len(values) != 1 {
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		w.WriteHeader(http.StatusBadRequest)
		_, _ = w.Write([]byte(`["Parameter accessToken: Required"]`))
		return
	}
	if api.oidc == nil {
		api.fail(w, r, errOpenIDUnavailable)
		return
	}
	claims, err := api.oidc.userinfo(r.Context(), values[0], nil)
	if err != nil {
		api.fail(w, r, err)
		return
	}

	email, hasEmail := claims["email"].(string)
	name, hasName := claims["name"].(string)
	var emailValue, nameValue *string
	if hasEmail {
		emailValue = &email
	}
	if hasName {
		nameValue = &name
	}
	tags, hasTags := claims["tags"]
	var tagsValue *[]string
	if hasTags && tags != nil {
		values := claimStrings(claims, "tags")
		tagsValue = &values
	}
	page := profileHTML(api.cfg.OpenID.Issuer, emailValue, nameValue, claimString(claims, "profile"), tagsValue)
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("Referrer-Policy", "no-referrer")
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	_, _ = w.Write([]byte(page))
}

func profileHTML(domain string, email, name *string, picture string, tags *[]string) string {
	var page strings.Builder
	page.WriteString(`<!DOCTYPE>
<html>
<head><style>*{font-family:Roboto,monospace}body{text-align:center}section{margin:20px}</style></head>
<body><div class="container"><section><img src="`)
	page.WriteString(safeImageURL(picture))
	page.WriteString(`"></section><section>Profile validated by domain: <span style="font-weight:bold">`)
	page.WriteString(escapeHTML(domain))
	page.WriteString(`</span></section><section>`)
	if email != nil {
		page.WriteString(`<p style="margin:0;font-size:12px">Your email or application id:</p><p style="margin:0 0 5px 0;font-weight:bold">`)
		page.WriteString(escapeHTML(*email))
		page.WriteString(`</p>`)
	}
	if name != nil {
		page.WriteString(`<p style="margin:0;font-size:12px">Your name:</p><p style="margin:0 0 5px 0;font-weight:bold">`)
		page.WriteString(escapeHTML(*name))
		page.WriteString(`</p>`)
	}
	if tags != nil {
		page.WriteString(`<p style="margin:0;font-size:12px">Your access right:</p><p style="margin:0 0 5px 0;font-weight:bold">`)
		page.WriteString(escapeHTML(strings.Join(*tags, ", ")))
		page.WriteString(`</p>`)
	}
	if email == nil && name == nil && tags == nil {
		page.WriteString(`<p style="margin:0">No information about your profile provided 😱</p>`)
	}
	page.WriteString(`</section></div></body></html>`)
	return page.String()
}

func escapeHTML(value string) string {
	return strings.NewReplacer("&", "&amp;", "<", "&lt;", ">", "&gt;", `"`, "&quot;", "'", "&#39;").Replace(value)
}

func safeImageURL(raw string) string {
	raw = strings.TrimSpace(raw)
	if strings.IndexFunc(raw, func(r rune) bool { return r <= 0x1f || r == 0x7f }) >= 0 {
		return profileImageFallback
	}
	if strings.HasPrefix(raw, "/") {
		if strings.HasPrefix(raw, "//") || len(raw) > 1 && raw[1] == '\\' {
			return profileImageFallback
		}
		return escapeHTML(raw)
	}
	u, err := url.Parse(raw)
	if err != nil || !(strings.EqualFold(u.Scheme, "http") || strings.EqualFold(u.Scheme, "https")) || u.Hostname() == "" || u.User != nil {
		return profileImageFallback
	}
	u.Scheme = strings.ToLower(u.Scheme)
	if u.Path == "" {
		u.Path = "/"
	}
	hostname := strings.ToLower(u.Hostname())
	port := u.Port()
	if u.Scheme == "http" && port == "80" || u.Scheme == "https" && port == "443" {
		port = ""
	}
	if strings.Contains(hostname, ":") {
		hostname = "[" + hostname + "]"
	}
	if port != "" {
		u.Host = hostname + ":" + port
	} else {
		u.Host = hostname
	}
	return escapeHTML(u.String())
}
