package mapedit

import (
	"encoding/json"
	"errors"
	"fmt"
	"path"
	"regexp"
	"slices"

	"github.com/workadventure/workadventure/server-go/internal/wam"
)

// Custom entities: images uploaded from the map editor, listed in a collection the front loads next to the maps
// (CustomEntityCollectionService).
const customCollection = "assets/entities/entities.json"

// customCollectionName is the collection of the custom entities, as the prefabRef of their copies on a map names it.
const customCollectionName = "custom entities"

// The commands on custom entities and uploaded files.
type (
	UploadEntity struct {
		ID, Name, ImagePath, Direction, Color string
		Tags                                  []string
		CollisionGrid                         any // nil: none
		DepthOffset                           *int32
		File                                  []byte
	}
	ModifyCustomEntity struct {
		ID, Name      string
		Tags          []string
		CollisionGrid any
		DepthOffset   *int32
	}
	DeleteCustomEntity struct{ ID string }
	// UploadFile stores the file of an "open file" property, readable through /private/files with a token, or the
	// sound of a "play audio" one, a public map asset.
	UploadFile struct {
		Kind             wam.FileKind // what it is for, which decides where it goes
		Name, PropertyID string
		File             []byte
	}
)

var imageFile = regexp.MustCompile(`(?i)\.(jpg|jpeg|png|webp)$`)

// customEntries decodes the custom entities collection; a missing one (nil) is empty.
func customEntries(file []byte) (map[string]any, []map[string]any, error) {
	c := map[string]any{"version": "1.0", "collection": []any{}, "collectionName": customCollectionName, "tags": []any{}}
	if file != nil {
		if err := json.Unmarshal(file, &c); err != nil {
			return nil, nil, err
		}
		if c == nil { // a JSON null
			return nil, nil, errors.New("The custom entities collection is not an object")
		}
	}
	raw, _ := c["collection"].([]any)
	entries := make([]map[string]any, 0, len(raw))
	for _, e := range raw {
		if m, ok := e.(map[string]any); ok {
			entries = append(entries, m)
		}
	}
	return c, entries, nil
}

// editCollection changes the custom entities collection; f gets its entries.
func editCollection(maps Maps, f func(entries []map[string]any) ([]map[string]any, error)) error {
	return maps.Edit(customCollection, func(file []byte) ([]byte, error) {
		c, entries, err := customEntries(file)
		if err != nil {
			return nil, err
		}
		if entries, err = f(entries); err != nil {
			return nil, err
		}
		c["collection"] = entries
		return json.Marshal(c)
	})
}

// withID are the indexes of the entries listed under id.
func withID(entries []map[string]any, id string) []int {
	var found []int
	for i, e := range entries {
		if e["id"] == id {
			found = append(found, i)
		}
	}
	return found
}

// notUnique refuses an id the collection already lists.
func notUnique(entries []map[string]any, id string) error {
	if len(withID(entries, id)) > 0 {
		return fmt.Errorf("Custom entity %s already exists", id)
	}
	return nil
}

// usedByAnotherCollection refuses an id that an entity of the map (wamFile, nil when there is none) takes from another
// collection than the custom one: deleting a custom entity takes off the map every entity of its prefab id
// (wam.DeleteEntitiesOf), whatever its collection.
func usedByAnotherCollection(wamFile []byte, id string) error {
	if wamFile == nil {
		return nil
	}
	var doc struct {
		Entities map[string]struct {
			PrefabRef struct {
				ID             string `json:"id"`
				CollectionName string `json:"collectionName"`
			} `json:"prefabRef"`
		} `json:"entities"`
	}
	if err := json.Unmarshal(wamFile, &doc); err != nil {
		return err
	}
	for _, e := range doc.Entities {
		if e.PrefabRef.ID == id && e.PrefabRef.CollectionName != customCollectionName {
			return fmt.Errorf("The id %s of the custom entity is already used by the collection %s", id, e.PrefabRef.CollectionName)
		}
	}
	return nil
}

// uploadEntity stores the image and lists the entity, owned by whoever uploaded it. wamFile is the map it is
// uploaded from.
func uploadEntity(maps Maps, ed Editor, c UploadEntity, wamFile []byte) error {
	image := path.Base(c.ImagePath)
	if !imageFile.MatchString(image) {
		return errors.New("File extension is not a supported image")
	}
	entry := map[string]any{"id": c.ID, "name": c.Name, "tags": orEmpty(c.Tags), "imagePath": c.ImagePath, "direction": c.Direction,
		"color": c.Color, "ownerId": ed.UUID}
	if c.CollisionGrid != nil {
		if !isGrid(c.CollisionGrid) {
			return errors.New("Invalid collision grid")
		}
		entry["collisionGrid"] = c.CollisionGrid
	}
	if c.DepthOffset != nil {
		entry["depthOffset"] = *c.DepthOffset
	}
	if err := usedByAnotherCollection(wamFile, c.ID); err != nil {
		return err
	}
	// The entity is listed before its image is stored: the collection edit is atomic, so an image another entity
	// lists is never replaced, and of two uploads of one image only one gets it.
	err := editCollection(maps, func(entries []map[string]any) ([]map[string]any, error) {
		if err := notUnique(entries, c.ID); err != nil {
			return nil, err
		}
		if slices.ContainsFunc(entries, func(e map[string]any) bool { p, _ := e["imagePath"].(string); return path.Base(p) == image }) {
			return nil, fmt.Errorf("The image %s is already used by another custom entity", image)
		}
		return append(entries, entry), nil
	})
	if err != nil {
		return err
	}
	if err := maps.Put("assets/entities/"+image, c.File); err != nil {
		_ = editCollection(maps, func(entries []map[string]any) ([]map[string]any, error) {
			return slices.DeleteFunc(entries, func(e map[string]any) bool { return e["id"] == c.ID && e["ownerId"] == ed.UUID }), nil
		})
		return err
	}
	return nil
}

func isGrid(v any) bool {
	rows, ok := v.([]any)
	return ok && !slices.ContainsFunc(rows, func(r any) bool {
		cells, ok := r.([]any)
		return !ok || slices.ContainsFunc(cells, func(c any) bool { _, n := c.(float64); return !n })
	})
}

func orEmpty(s []string) []string {
	if s == nil {
		return []string{}
	}
	return s
}

// mayChange: map editors, or whoever uploaded it.
func mayChange(ed Editor, entry map[string]any, verb string) error {
	owner, _ := entry["ownerId"].(string)
	if ed.CanEdit || (owner != "" && owner == ed.UUID) {
		return nil
	}
	return fmt.Errorf("User %s is not allowed to %s the custom entity %v: only its creator or a user with map edit rights can.", ed.UUID, verb, entry["id"])
}

func modifyCustomEntity(maps Maps, ed Editor, c ModifyCustomEntity) error {
	return editCollection(maps, func(entries []map[string]any) ([]map[string]any, error) {
		i := slices.IndexFunc(entries, func(e map[string]any) bool { return e["id"] == c.ID })
		if i < 0 {
			return nil, fmt.Errorf("Custom entity %s not found", c.ID)
		}
		if err := mayChange(ed, entries[i], "modify"); err != nil {
			return nil, err
		}
		e := entries[i]
		e["name"], e["tags"] = c.Name, orEmpty(c.Tags)
		delete(e, "collisionGrid")
		if c.CollisionGrid != nil {
			if !isGrid(c.CollisionGrid) {
				return nil, errors.New("Invalid collision grid")
			}
			e["collisionGrid"] = c.CollisionGrid
		}
		delete(e, "depthOffset")
		if c.DepthOffset != nil {
			e["depthOffset"] = *c.DepthOffset
		}
		return entries, nil
	})
}

// deleteCustomEntity removes id from the collection and returns the removed entry and its image key so the
// caller can remove the asset only after the map edit succeeds (or restore the entry if the map edit fails).
func deleteCustomEntity(maps Maps, ed Editor, id string) (map[string]any, string, error) {
	var removed map[string]any
	var image string
	err := editCollection(maps, func(entries []map[string]any) ([]map[string]any, error) {
		found := withID(entries, id)
		if len(found) == 0 {
			return nil, fmt.Errorf("Custom entity %s not found", id)
		}
		if len(found) > 1 {
			return nil, fmt.Errorf("Custom entity %s is listed %d times: which one to delete is ambiguous", id, len(found))
		}
		i := found[0]
		if err := mayChange(ed, entries[i], "delete"); err != nil {
			return nil, err
		}
		removed = entries[i]
		image, _ = removed["imagePath"].(string)
		return slices.Delete(entries, i, i+1), nil
	})
	if err != nil {
		return nil, "", err
	}
	var imageKey string
	if image != "" {
		imageKey = "assets/entities/" + path.Base(image)
	}
	return removed, imageKey, nil
}

func restoreCustomEntity(maps Maps, entry map[string]any) {
	if entry == nil {
		return
	}
	id, _ := entry["id"].(string)
	if id == "" {
		return
	}
	_ = editCollection(maps, func(entries []map[string]any) ([]map[string]any, error) {
		if len(withID(entries, id)) > 0 {
			return entries, nil
		}
		return append(entries, entry), nil
	})
}

func uploadFile(maps Maps, c UploadFile) error {
	key, err := wam.UploadedFile(c.Kind, c.Name, c.PropertyID)
	if err != nil {
		return err
	}
	return maps.Put(key, c.File)
}
