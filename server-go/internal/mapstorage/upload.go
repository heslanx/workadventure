package mapstorage

import (
	"archive/zip"
	"context"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"math"
	"net/http"
	"net/url"
	"os"
	"path"
	"path/filepath"
	"slices"
	"strings"
	"time"

	"github.com/workadventure/workadventure/server-go/internal/httpx"
	"github.com/workadventure/workadventure/server-go/internal/wam"
)

func (s *Store) upload(w http.ResponseWriter, r *http.Request, o Options) {
	if o.MaxUncompressed < 0 {
		slog.Error("map upload: the maximum unzipped size is negative", "max", o.MaxUncompressed)
		http.Error(w, "Invalid server configuration", http.StatusInternalServerError)
		return
	}
	if err := r.ParseMultipartForm(32 << 20); err != nil {
		http.Error(w, "No file was uploaded.", http.StatusBadRequest)
		return
	}
	defer r.MultipartForm.RemoveAll()
	file, header, err := r.FormFile("file")
	if err != nil {
		http.Error(w, "No file was uploaded.", http.StatusBadRequest)
		return
	}
	defer file.Close()
	directory, err := s.scoped(r, strings.Trim(r.FormValue("directory"), "/"))
	if err != nil || strings.Contains(directory, "..") {
		http.Error(w, "Invalid directory", http.StatusBadRequest)
		return
	}
	archive, err := zip.NewReader(file, header.Size)
	if err != nil {
		http.Error(w, "Invalid zip file", http.StatusBadRequest)
		return
	}
	contents, names, ok := readZipEntries(w, archive, o.MaxUncompressed)
	if !ok {
		return
	}
	errs := map[string]report{}
	for _, name := range names {
		exists := func(p string) bool { _, ok := contents[path.Join(path.Dir(name), p)]; return ok }
		if rep := validateFile(name, contents[name], exists); rep != nil {
			errs[name] = rep
		}
	}
	if len(errs) > 0 {
		httpx.WriteJSON(w, http.StatusBadRequest, errs)
		return
	}

	var template []byte
	if o.WAMTemplateURL != "" && slices.ContainsFunc(names, func(n string) bool { return path.Ext(n) == ".tmj" }) {
		if template, err = fetch(r.Context(), o.WAMTemplateURL); err != nil {
			slog.Error("map upload: WAM_TEMPLATE_URL", "error", err)
			http.Error(w, "Cannot read the WAM template", http.StatusInternalServerError)
			return
		}
	}
	if !s.replaceDirectory(w, directory, names, contents, o.EntityCollections, template) {
		return
	}
	for _, name := range names {
		if path.Ext(name) == ".wam" {
			s.changed(path.Join(directory, name), false)
		}
	}
	s.notifyDomain(r)
	_, _ = io.WriteString(w, "File successfully uploaded.")
}

// readZipEntries extracts non-hidden regular files from archive up to maxUncompressed bytes.
func readZipEntries(w http.ResponseWriter, archive *zip.Reader, maxUncompressed int64) (map[string][]byte, []string, bool) {
	if maxUncompressed < 0 {
		http.Error(w, "Invalid server configuration", http.StatusInternalServerError)
		return nil, nil, false
	}
	contents := map[string][]byte{}
	var names []string
	limit, total := uint64(maxUncompressed), uint64(0)
	for _, e := range archive.File {
		if e.FileInfo().IsDir() || hidden(e.Name) {
			continue
		}
		if strings.Contains(e.Name, "..") {
			http.Error(w, "Invalid path in the zip file: "+e.Name, http.StatusBadRequest)
			return nil, nil, false
		}
		data, err := unzip(e, limit-total)
		if errors.Is(err, errTooLarge) {
			http.Error(w, fmt.Sprintf("File too large. Unzipped files should be less than %d bytes.", maxUncompressed), http.StatusRequestEntityTooLarge)
			return nil, nil, false
		}
		if err != nil {
			http.Error(w, "Invalid zip file: "+err.Error(), http.StatusBadRequest)
			return nil, nil, false
		}
		total += e.UncompressedSize64
		contents[e.Name] = data
		names = append(names, e.Name)
	}
	return contents, names, true
}

// replaceDirectory replaces directory's contents under s.tree, keeping .wam files whose .tmj was re-uploaded without them.
func (s *Store) replaceDirectory(w http.ResponseWriter, directory string, names []string, contents map[string][]byte, entityCollections []string, template []byte) bool {
	s.tree.Lock()
	defer s.tree.Unlock()
	root, err := s.folder(directory)
	if err != nil {
		http.Error(w, "Invalid directory", http.StatusBadRequest)
		return false
	}
	maps := slices.DeleteFunc(slices.Clone(names), func(n string) bool { return !strings.Contains(n, ".wam") && !strings.Contains(n, ".tmj") })
	// deleteFilesExceptWAM: a .wam stays when the zip brings its .tmj without it (the map is replaced, its edits
	// are kept).
	for _, f := range walk(root) {
		if strings.Contains(f, ".wam") && slices.Contains(maps, strings.Replace(f, ".wam", ".tmj", 1)) && !slices.Contains(maps, f) {
			continue
		}
		_ = os.Remove(filepath.Join(root, filepath.FromSlash(f)))
	}
	for _, name := range names {
		if err := writeFile(filepath.Join(root, filepath.FromSlash(path.Clean("/"+name))), contents[name]); err != nil {
			slog.Error("map upload", "file", name, "error", err)
			http.Error(w, "Cannot store "+name, http.StatusInternalServerError)
			return false
		}
	}
	for _, name := range names {
		if path.Ext(name) != ".tmj" || slices.ContainsFunc(names, func(n string) bool { return path.Ext(n) == ".wam" && baseName(n) == baseName(name) }) {
			continue
		}
		wamFile := filepath.Join(root, filepath.FromSlash(path.Clean("/"+strings.Replace(name, ".tmj", ".wam", 1))))
		if _, err := os.Stat(wamFile); err == nil {
			continue
		}
		generated, err := wam.Generated(name, contents[name], entityCollections, template)
		if err == nil {
			err = writeFile(wamFile, generated)
		}
		if err != nil {
			slog.Error("map upload", "file", wamFile, "error", err)
		}
	}
	s.forget(directory)
	return true
}

// baseName is path.parse(p).name: the file name without its extension (directories are ignored, like map-storage).
func baseName(p string) string { return strings.TrimSuffix(path.Base(p), path.Ext(p)) }

// errTooLarge: the files of a zip announce more than the space left for them.
var errTooLarge = errors.New("too large")

// unzip reads an entry that announces at most left bytes. The announced size is compared without an addition, so that
// a ZIP64 size cannot wrap the total, and kept below MaxInt64, since one byte past it is read.
func unzip(e *zip.File, left uint64) ([]byte, error) {
	size := e.UncompressedSize64
	if size > left || size >= math.MaxInt64 {
		return nil, errTooLarge
	}
	in, err := e.Open()
	if err != nil {
		return nil, err
	}
	defer in.Close()
	data, err := io.ReadAll(io.LimitReader(in, int64(size)+1))
	if err != nil {
		return nil, err
	}
	if uint64(len(data)) > size {
		return nil, fmt.Errorf("%s is bigger than announced", e.Name)
	}
	return data, nil
}

// urlWithoutSecrets strips credentials, query parameters, and fragments before logging a URL.
func urlWithoutSecrets(u url.URL) url.URL {
	u.User, u.RawQuery, u.ForceQuery, u.Fragment, u.RawFragment, u.Opaque = nil, "", false, "", "", ""
	return u
}

// templateClient fetches the WAM template, a small document: 10 s is plenty.
var templateClient = &http.Client{Timeout: 10 * time.Second}

func fetch(ctx context.Context, rawURL string) ([]byte, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, rawURL, nil)
	if err != nil {
		// The parse error quotes the raw URL, and a malformed one can keep its password outside the userinfo.
		return nil, errors.New("invalid WAM_TEMPLATE_URL")
	}
	safe := urlWithoutSecrets(*req.URL)
	resp, err := templateClient.Do(req)
	if err != nil {
		return nil, fmt.Errorf("GET %s: %w", &safe, safeCause(err))
	}
	defer resp.Body.Close()
	if resp.StatusCode/100 != 2 {
		return nil, fmt.Errorf("GET %s: %s", &safe, resp.Status)
	}
	body, err := io.ReadAll(io.LimitReader(resp.Body, 10<<20))
	if err != nil {
		return nil, fmt.Errorf("GET %s: read body: %w", &safe, safeCause(err))
	}
	return body, nil
}

// safeCause drops the *url.Error envelope, which quotes the request URL, and keeps the cause only when its text
// names no URL: a redirect's Location parse error quotes the server-supplied target.
func safeCause(err error) error {
	var ue *url.Error
	if errors.As(err, &ue) {
		err = ue.Err
	}
	if msg := err.Error(); strings.Contains(msg, "://") || strings.ContainsAny(msg, "?@#") {
		return errors.New("request failed")
	}
	return err
}
