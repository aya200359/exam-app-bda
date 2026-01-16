# Fix: Frontend undefined.length Error

**Commit:** `f63633c`  
**Date:** Jan 11, 2026  
**Status:** Ready for Review

---

## Problem

Frontend was crashing with:
```
Cannot read properties of undefined (reading 'length')
```

### Root Cause
API endpoints return responses in the shape:
```json
{ "ok": true, "data": ... }
```

However:
- Some endpoints return `data` as an **object** (e.g., `/api/schedule`)
- Others return `data` as an **array** (e.g., `/api/departements`)

Frontend code was calling `.length` and `.forEach()` directly on the response object, causing `undefined.length` when `data` was an object instead of an array.

### Affected Endpoints
- `/api/schedule` — returns object (groups keyed by id)
- `/api/sessions` — returns array
- `/api/student_schedule` — returns array  
- `/api/periodes` — returns array
- `/api/professeurs` — returns array
- Dashboard endpoints — return arrays

---

## Solution

### Changes Made

#### 1. **Added `ensureArray()` helper**
Normalizes responses to always be arrays:
```javascript
function ensureArray(x){
  if(!x) return [];
  return Array.isArray(x) ? x : Object.values(x);
}
```

#### 2. **Added `normalizeToExamRows()` for schedule data**
Flattens grouped schedule object into exportable exam rows:
```javascript
function normalizeToExamRows(data){
  // Returns flat array of exam rows with CSV-export keys
  if(!data) return [];
  if(Array.isArray(data)) return data;
  return Object.values(data).flatMap(group => {
    return (group.exams || []).map(exam => ({
      DateLabel: exam.dateLabel ?? exam.date ?? "",
      Start: exam.start ?? "",
      End: exam.end ?? "",
      Module: exam.module ?? "",
      Room: exam.room ?? "",
      Building: exam.building ?? "",
      FullGroupLabel: group.label ?? ""
    }));
  });
}
```

#### 3. **Guarded all `.length` and `.forEach()` calls**
Before using array methods, ensure data is coerced:
```javascript
// Before:
const rows = await api.schedule(...);
lastRows = rows;
renderGroupTables(rows);
setMsg(`Loaded ${rows.length} rows ✅`);

// After:
const rows = await api.schedule(...);
renderGroupTables(rows);
const flat = normalizeToExamRows(rows);
lastRows = flat;
setMsg(`Loaded ${flat.length} rows ✅`);
```

### Files Updated
1. **`frontend/assets/js/student.js`**
   - `ensureArray()` + `normalizeToExamRows()` helpers
   - Guard: `loadDepts()`, `loadFormations()`, `loadAnnees()`, `loadPeriodes()`
   - Guard: `schedule` load and export
   - Guard: `student_schedule` load and export

2. **`frontend/assets/js/prof.js`**
   - `ensureArray()` helper
   - Guard: `professeurs` list
   - Guard: `prof_schedule` response

3. **`frontend/assets/js/manager.js`**
   - `ensureArray()` helper
   - Guard: `periodes` list
   - Guard: `preview` and `conflicts` responses

4. **`frontend/assets/js/dashboard.js`**
   - `ensureArray()` helper
   - Guard: `periodes`, `roomDist`, `topRooms`, `profLoad`, `conflicts`

---

## Testing

### Smoke Test Results ✅
```
GET /api/health → { ok: true, data: { status: "up" } }
GET /api/departements → { ok: true, data: [ {...}, ... ] }
GET /api/periodes → { ok: true, data: [ {...}, ... ] }
GET /api/schedule?... → { ok: true, data: {} }  ← object, now handled
GET /api/student_schedule?... → { ok: true, data: [ {...}, ... ] }
```

### Manual Testing (Recommended)
1. Start API:
```bash
python -m api.app_api
```

2. Serve frontend:
```bash
cd frontend
python -m http.server 5500
```

3. Test flows:
   - **Student**: Load session → Load schedule → Export CSV
   - **Professor**: Select professor → Load schedule
   - **Manager**: Preview period → Check conflicts
   - **Dashboard**: Load analytics

4. Check browser console for errors (should be none).

---

## Impact
- ✅ Eliminates undefined.length crashes
- ✅ Handles both array and object API responses
- ✅ Maintains backward compatibility (API unchanged)
- ✅ Improves robustness of frontend data handling

---

## Review Checklist
- [ ] Code follows the ensureArray pattern consistently
- [ ] All API callers are guarded
- [ ] CSV exports work with flattened data
- [ ] No regression in UI rendering (groups still render correctly)
- [ ] Browser console is clean during UI flows
