# NPI API (`api/npi`)

## Core: projects / lookups / tasks / files / review / setup (backend-1, `Controllers/Npi/NpiController.cs`)
camelCase JSON; ids keep DB casing (`projectID`, `taskID`, `leaderUserID`). Dates are `yyyy-MM-ddT00:00:00` (slice 0-10). Errors `{message}` Thai: 400 rule, 403 right, **409 = Ver changed -> RELOAD**. View = `npi` or `npiApprove` or `npiAdmin`. Every write logs `NPI_*` + LiveBus `npi`. Writes return the fresh row so the screen merges it (new `ver`).
- `GET lookups` -> `{customers:[{code,name}], users:[UserOpt], leaders:[UserOpt] (decision 6: Product Eng & Die section/units + head position), positions:[string], depts:[string], symbols:[SymbolDef]}`; UserOpt = `{userID,fullName,position}`.
- `GET projects?customer=` -> `[Project]`; Project = `{projectID,projectName,description,projectType,customerCode,customerName,modelCode,leaderUserID,leaderName,memberUserIDs[],memberNames[],startDate,endDate,status,targetSpttPct,targetPrepPn,targetAccuracyNg,imageFileName,spttPct,updatedAt,updatedBy,updatedByName}`.
- `GET projects/{id}` -> `{kpi:{project,stages:[{stage,total,accepted,pct,late}x4],tasksTotal,tasksAccepted,onTime,late,atRisk,notStarted,prepPnDone,prepPnTotal,accuracyOk,accuracyNg,accuracyWaiting}, can:{view,add,edit,approve,admin}}`.
- `POST projects` (npiAdd) body `{projectName*,description,projectType*(NEW_MODEL|EOP_CHANGE),customerCode*,modelCode,leaderUserID*,memberUserIDs*[>=1],startDate,endDate,targetSpttPct?,targetPrepPn?,targetAccuracyNg?}` -> `{projectID}`; copies active TaskTemplates into Tasks; status starts PLANNING.
- `PUT projects/{id}` same body (leader / creator with npiEdit, or npiAdmin); members replaced. `DELETE projects/{id}` (npiAdmin, soft).
- `GET projects/{id}/tasks?stage=` -> `[Task]`; Task = `{taskID,projectID,templateID,stage,sectionName,sortNo,taskTitle,depts,npiPartID,startDate,finishDate,reviseDate,responseUserID,responseName,progress,status,revisionNo,evidenceCount,examCount,lastStatusAt,lastStatusBy,lastStatusByName,submittedBy,firstSubmitAt,ver(base64)}`. `GET tasks/{taskId}` -> Task.
- `POST projects/{id}/tasks` body `{stage*,sectionName*,taskTitle*,depts("PE,ENG"),sortNo?}` -> Task.
- `PUT tasks/{taskId}` body `{ver*,startDate,finishDate,reviseDate,responseUserID,progress(0|25|50|75|100),npiPartID}` (full replace) -> Task. NOT_STARTED -> IN_PROGRESS. SUBMITTED / ACCEPTED = 400 locked. Who: members / leader / response with npiEdit (or npiAdmin).
- `POST tasks/{taskId}/send|accept|reject|reopen` body `{ver*,remark}` -> Task. SEND needs start, finish, response, progress 100, >=1 EVIDENCE + >=1 EXAM (message lists what is missing). ACCEPT / REJECT / REOPEN: project leader or task response with npiApprove (npiAdmin too); never the user who sent this revision; REJECT / REOPEN need `remark`; REJECT = revisionNo + 1.
- `GET tasks/{taskId}/history` -> `[{historyID,taskID,revisionNo,action(SUBMIT|ACCEPT|REJECT|REOPEN),remark,progress,byUserID,byName,at}]` newest first.
- `GET review-queue` (npiApprove / npiAdmin) -> `[{task:Task,projectName,customerCode,customerName,submittedByName,submittedAt}]` SUBMITTED where I am leader / response (admin: all), my own sends excluded.
- `GET projects/{id}/files?taskId=&npiPartId=&checkId=&problemId=` -> `[{fileID,projectID,taskID,npiPartID,problemID,checkID,kind,revisionNo,fileName,sizeBytes,uploadedBy,uploadedByName,uploadedAt}]` newest revision first.
- `POST files` multipart `file, projectId, kind(EVIDENCE|EXAM|IMAGE|MODEL), taskId?, npiPartId?, problemId?, checkId?` -> `{fileID,fileName,kind,sizeBytes}`. EVIDENCE/EXAM need taskId (task not SUBMITTED/ACCEPTED). EXAM = PDF only; IMAGE = jpg/png/gif/webp/bmp; MODEL = 3D (glb ...) 50 MB; others 25 MB; chat blocked list (.exe .js .html .svg ...). First file on a NOT_STARTED task -> IN_PROGRESS.
- `GET files/{fileId}?download=` -> blob (image / PDF / glb with their type, else download). Fetch as blob (X-Frame-Options DENY).
- `DELETE files/{fileId}` soft: uploader while the task is not SUBMITTED / ACCEPTED, or npiAdmin.
- `GET setup/template` (npiAdmin) -> `[{templateID,stage,sectionName,sortNo,taskTitle,depts,isActive}]`; `PUT setup/template` same list (templateID 0 = new; never deleted, isActive false hides) -> `{added,updated}`.
- `GET setup/symbols` -> `[{code,label,labelTh,shape,color,sortNo,atRiskDays}]`; `PUT setup/symbols` (npiAdmin) same list -> `{updated}`.


## Prep / Accuracy / Parts / Problems / Dashboard (backend-2, `Controllers/Npi/NpiPrepController.cs`)
All under `api/npi`, camelCase JSON, errors `{message}` (Thai; 400 / 403). Read = right `npi`; POST part/problem = `npiAdd`; PUT/DELETE = `npiEdit`. Every write logs `NPI_*` and publishes LiveBus `npi`.
Symbols: `NOT_STARTED | ON_TIME | AT_RISK | DELAY | COMPLETED` (R9, computed server side; AT_RISK days from NPI.StatusSymbols, default 7).

**Parts**: `GET projects/{id}/parts` -> `[{npiPartID,projectID,sortNo,partNo,partName,partType,partID,volumePerMonth,imageFileName,modelFileName}]` (PascalCase keys from SQL).
`POST projects/{id}/parts` body `{partNo*,partName,partType(PIPE|BKT|OTHER),partId?,volumePerMonth?,sortNo?}` -> `{npiPartId}`; creates 5 TOOLING items (DIE JIG CF LAYOUT MAT), 6 x 4 items (milestones CV SKK 1A MPT QCS SOP x PLAN COCHECK DELIVERY AUDIT) and 5 AccuracyChecks (CV SKK 1A MPT QCS). `PUT projects/{id}/parts/{pid}` same body. `DELETE ...` soft.
**Prep**: `GET projects/{id}/prep` -> `{atRiskDays, parts:[{npiPartId,partNo,partName,ready,milestones:[{milestone(TOOLING|CV|...|SOP),symbol,items:[{prepItemId,itemKey,sortNo,planStart,planFinish,actualFinish,progress,result,symbol}]}]}]}`.
`PUT projects/{id}/prep/{itemId}` body `{planStart,planFinish,actualFinish,progress(0|25|50|75|100),result(null|PASS|NOT_PASS)}` (full replace of those fields).
**Accuracy**: `GET projects/{id}/accuracy` -> `{parts:[{npiPartId,partNo,partName,isNg,checks:[{checkId,stage,planStart,planFinish,targetPct,actualPct,result(null|PASS|NOT_PASS),remark,dieValue,jigValue,files:[{fileId,kind(IMAGE|MODEL),fileName}]|null}]}]}`.
`PUT projects/{id}/accuracy/{checkId}` body `{planStart,planFinish,targetPct(0-100, default 90),actualPct(null|0-100),remark(<=500),dieValue(<=10),jigValue(<=10)}`. Files are uploaded by `POST files` (backend-1) with `checkId` (NPI.Files.CheckID); this API only lists them.
**Problems**: `GET projects/{id}/problems?area=&status=` -> `[{problemId,area,npiPartId,partNo,taskId,prepItemId,title,action,ownerUserId,ownerName,dueDate,status,isTopIssue,isDelay}]` (top issues first). `POST` -> `{problemId}`, `PUT projects/{id}/problems/{pid}`; body `{area(SPTT|PREP|ACCURACY),npiPartId?,taskId?,prepItemId?,title*,action,ownerUserId,dueDate,status(WAITING|IN_PROGRESS|COMPLETED),isTopIssue}`. No delete.
**Dashboard**: `GET dashboard?customer=` -> `{asOf,atRiskDays,customers:[{customerCode,customerName,modelCount,projectCount,projects:[P]}]}`, P = `{projectId,projectName,customerCode,customerName,modelCode,status,leaderUserId,startDate,endDate,targets:{spttPct,prepPn,accuracyNg},sptt:[{stage,active,accepted,pct}x4],spttPct,tasksActive,tasksAccepted,late,due7,due14,prep:{parts,ready,milestones:[{milestone,symbol}]},ngParts,topIssueCount,topIssues:[{problemId,title,dueDate}](3)}`.
`GET dashboard/projects/{id}` -> `{summary:P, prep:<GET prep>, accuracy:<GET accuracy>, lateTasks:[{TaskID,Stage,TaskTitle,ResponseUserID,Deadline,Status}] (30), topIssues:[problem]}`.
Assumed schema names (backend-1 must match): AccuracyChecks.DieValue/JigValue NVARCHAR(10), Remark >=500, NPI.Files.CheckID, audit cols UpdatedBy/UpdatedAt, DbSchema.HasNpi.

## 3D models (backend-1, `NpiController.cs`) - house `PartModelViewer` with `base="/npi/parts/{id}/model"` or `"/npi/accuracy/{checkId}/model"`, `glbOnly`, `noSpecs`
- `GET parts/{npiPartId}/model` · `GET accuracy/{checkId}/model` -> `{url,fileName,size,updatedAt,specs:[]}` (url null = none). `url` = `.../model/file?v={fileID}` serves the glb inline (`model/gltf-binary`, nosniff).
- `POST .../model` multipart `file` (.glb / .gltf, 50 MB, signature checked; members / leader with npiEdit or npiAdmin) -> same shape; replaces the previous model (old row soft-deleted, NPI.Files Kind MODEL). Part model also sets `Parts.modelFileName`. `DELETE .../model` -> same shape (empty). Log `NPI_MODEL`, LiveBus `npi`.
- `POST files` with `npiPartId` (no checkId) and kind IMAGE / MODEL also sets `Parts.imageFileName` / `modelFileName` (= original file name; show the picture via `GET files/{fileId}`).

### Round 2 (rights, backend-2)
`/api/me` adds `npiDelete`. Rights: VIEW = GET · ADD = new part / problem · EDIT = change · DELETE = `DELETE projects/{id}/parts/{pid}` (was EDIT). Every write also needs Leader / member (NpiRules.CanWork with the matching right) or NpiAdmin. `DELETE projects/{id}/problems/{pid}` and `setup/tooling` follow after script 192.
**N4 (backend-2, script 192)**: `GET projects/{id}/prep` now `{atRiskDays, symbols:[{code,shape,color}] (global), parts:[...]}`; each item adds `label, groupName, hasResult, headColor, symbols:[{code,shape,color}x5]` (heading override else global); only ACTIVE headings are returned, items ordered by heading SortNo. Dashboard prep symbols use the same active headings.
`GET/PUT setup/tooling` (npiAdmin): `[{headingId,milestone,itemKey,groupName,label,sortNo,hasResult,headColor,isActive,symbols:[{code,shape,color}]}]`. PUT: headingId 0 = new (ItemKey auto from label, A-Z0-9_ max 12); existing = update (milestone / itemKey fixed); rows not sent are untouched; nothing is deleted (isActive false hides). Only symbols that differ from the global are stored. Save backfills missing PrepItems (insert only) and returns the new list. Log NPI_TOOLING_SETUP, LiveBus npi.

`GET/PUT setup/response-pool` (npiAdmin, script 193): GET `{items:[{kind,value}], options:{divisions,sections,units,positions:[{value,count}]}, users:[{userID,fullName,position,division,section,department}]}` (items = active rows, kind DIVISION / SECTION / UNIT / POSITION). PUT body `{items:[{kind,value}]}` replaces the active set (others IsActive 0, never deleted; max 500, value max 100) and returns the GET shape. Log NPI_RESPONSE_POOL_SETUP, LiveBus npi. `lookups.responders` = active users in the pool (org match by division / section / unit AND position match; empty org rows = any org, empty position rows = manager..head). Changing a task ResponseUserID to someone outside `responders` = 400.
`DELETE projects/{id}/problems/{pid}` soft (npiDelete + Leader/member or Admin); problem list / dashboard filter IsDeleted = 0. New part creates one PrepItem per active heading.

## Round 2 (backend-1, PLAN-npi-2 A + B + rights)
- **Leader pool**: `lookups.leaders` = every active user whose position contains หัวหน้า or ผู้จัดการ (not ประธาน), any department; `UserOpt` now also has `department`. POST/PUT project rejects another leader: 400 "หัวหน้าโครงการต้องเป็นผู้จัดการหรือหัวหน้างาน".
- **Task** adds `lastRemark` (remark of the newest history row; the reject reason while REJECTED, null after a later action without remark).
- **Sign chat**: after SEND commits, chat from the sender to the project Leader + task Response (distinct, never the sender): `✍ NPI รออนุมัติ\n<project> · SPTT#n · <task>\nREV n\n[[NPISIGN:<taskID>]]`. After ACCEPT / REJECT: chat from the judge to the sender of that revision: `✔ NPI อนุมัติแล้ว ...` / `✖ NPI ไม่อนุมัติ: <remark> ...` (+ same token). REOPEN: none. Chat errors never undo the action.
- `GET sign/results?days=3` (1-30, any NPI view) -> `[{historyID,taskID,projectID,projectName,stage,taskTitle,revisionNo,action(ACCEPT|REJECT),remark,byUserID,byName,at}]` newest first: decisions on tasks whose preceding SUBMIT was mine. Use `historyID` to detect new items.
- `GET review-queue` items add `leaderUserID`, `leaderName` (shape: `{task,projectName,customerCode,customerName,submittedByName,submittedAt,leaderUserID,leaderName}`).
- **Bell** (`GET api/notifications`): `NPISIGN` (warning, my review queue, rows href `#npisign:<taskID>`) for npiApprove / npiAdmin; `NPIDONE` (info, my results of the last 3 days, same href) for any NPI view.
- **Rights**: `can` adds `delete`. DELETE project / model = npiDelete or npiAdmin. POST tasks = npiAdd (members / leader of the project). PUT project = npiEdit (leader / creator) or npiAdmin. DELETE file = npiAdmin, or (npiDelete, or the uploader with npiEdit) while the task is not SUBMITTED / ACCEPTED.

### Delete owners (round 2 security)
- `DELETE projects/{id}`: Admin, or DELETE right + Leader or creator.
- `DELETE files/{id}`: Admin; uploader with EDIT before SEND; or DELETE right + Leader/member/Response of that project (locked SUBMITTED/ACCEPTED tasks: Admin only).
- `DELETE parts/{id}/model`: EDIT or DELETE right + membership.
