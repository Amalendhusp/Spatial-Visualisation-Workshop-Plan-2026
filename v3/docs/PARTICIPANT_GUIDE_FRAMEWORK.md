# Flat⇄Form participant guide framework

**Discussion draft · 18 December 2026**  
Audience: participants and the researcher who introduces the tools. This is a framework for an illustrated guide, not final participant wording. It reflects the current Participant application and native Panel Studio source. Replace every `[screenshot]` marker with a capture from the exact build used in the study. Capture the installed CLO version before making its screenshots.

## 1. Guide format

Make two short guides: **A. Workshop application and Panel Studio** and **B. CLO familiarisation for Stage 2**. Give each action one annotated screenshot, a short instruction, and one neutral example. Number the callouts on screenshots and use the same number in the text. Highlight only the control being discussed; keep a full-screen locator image at the start of each guide. Add an accessible text description for each screenshot. End each section with a small “I can now…” check that participants can try without revealing a garment solution.

Use a consistent page pattern:

1. **Where you are:** screen title, current stage, and visible progress.
2. **What this area is for:** one sentence.
3. **Try it:** exact control and observable result.
4. **Example:** a neutral practice action, separate from the assessed garment.
5. **What to save or finish:** only the evidence required for that stage.
6. **If stuck:** how to return, save, or ask the researcher for technical help.

The participant guide should explain *how to use a control* without telling participants which panels, proportions, seams, or hints to choose for the research task. Label optional references as optional; explain that revealing one may unlock the next. Do not present all references at once in an illustration if the live task releases them progressively.

## 2. A · Workshop application

### A0. Starting or resuming

Illustrate both supported entry routes: open the researcher-provided JSON task file or, when the development cloud flow is ready, open the assigned link and sign in with the registered Google account. Show the package check screen, the assigned-activity list, and **Save progress / Save & pause**. Explain that participants follow only the activities assigned to them. A saved JSON progress file can be reopened in standalone mode. Cloud sign-in is not yet available for a live participant trial: the development project's Google provider still reported disabled on 18 December 2026.

**Screenshot plan:** `[A0-1]` start/import; `[A0-2]` confirm assigned package; `[A0-3]` left activity rail and save controls. Highlight the active stage, not unassigned stages.

### A1. One stage, three screens

On the **Brief**, highlight: stage title and time budget, task image, three action steps (or Task 1B's paragraphs), the **Studio** card, the **Survey** card if present, and the completion message. In **Studio**, highlight the task/reference area, tray, workspace, timer and Finish button. On **Reflect**, show how to move through and finish the stage survey. Some stages include a file upload; show it only where the assigned task calls for it. Completion advances according to the assigned package, so the next stage may differ between participants.

**Screenshot plan:** `[A1-1]` Brief with numbered callouts; `[A1-2]` Studio layout; `[A1-3]` Reflect/survey; `[A1-4]` completed-stage confirmation.

### A2. Stage cards for the illustrated guide

| Activity | What the participant is asked to do | Primary material and optional references | Guide example and completion cue |
|---|---|---|---|
| **Panel Studio Training Task** | Practise the interface using a circle, triangle and square. This is repeatable and is not an assessed stage. | Three neutral shapes; no garment hints. | Put a circle on the workspace, trace its outline, move it, undo, zoom, then **Finish Training**. Do not use a garment example. |
| **Pre-test** | Study a garment image; make and arrange the 2D panels the participant believes would construct it. | Full garment image first; front/back and flat sketch are progressively available. | Show where to find the image, basic-panel tray, Pen and Finish. Do not demonstrate a solution. Use the same guide wording for the Post-test. |
| **Stage 1 · Identify and arrange panels** | Identify/create panels and arrange them for construction. | Full garment image first; additional views, half arrangement and individual-panel reveal follow in order. | Demonstrate tray, selection and workspace with neutral shapes. Explain that a revealed reference remains available; do not recommend when to reveal it. |
| **Task 1B · Identify and Arrange Garment Panels** | Select from the supplied panel set and arrange the selected pieces to represent the participant's understanding. | Full garment image; front/back and flat sketch can be revealed. The complete candidate panel set is already in the tray. | Show how to place, move, rotate, reconsider and remove a neutral panel. **Size is fixed**; drawing, duplication and scaling are not part of this task. Finish in Studio, then use **Mark stage complete**; this task currently has no survey. |
| **Stage 2 · Construct the garment** | Construct only the top garment from the given arrangement, physically or in CLO. | **Full Panel Arrangement is supplied before starting** as task input, not as a hint. Other references remain progressive. | Show where to download the arrangement and where to attach the requested CLO file/screenshots or physical photos. A nonempty Panel Studio workspace or workspace PNG is not a condition for Stage 2 completion. |
| **Stage 3 · Style-line panel** | Develop the 2D panels for the marked area and consolidate into a finished panel shape. | Marked garment is primary; later references include marked views, half arrangement, then full arrangement, then individual panels. | Show the marked-area reference and the tools, without tracing the assessed style line. Stage 3 exposes Panel Studio's **PDF** export as well as PNG. |
| **Post-test** | Repeat the Pre-test type of task as a closing activity. | Same reference progression as Pre-test. | Reuse the Pre-test guide wording and screenshot pattern; do not prompt comparison with the participant's earlier answer. |

**Stage 1A** is a placeholder in the current build. Do not publish participant instructions for it until the activity is implemented and its protocol is confirmed.

### A3. Panel Studio map and tool pages

Create one full-screen map with four numbered zones: **top bar** (stage, timer, Full Screen, Finish), **left panel** (task brief and available reference tabs), **panel tray** (source shapes/panels), and **workspace** (A4 canvas and tools). Then give one short page per tool family:

| Tool family | Highlight and neutral “try it” action | Stage availability / caution |
|---|---|---|
| Tray and Select & Move | Place a training shape; click it, drag it, and deselect it. | In Task 1B, each tray panel is used once while placed. |
| Rotate, mirror, duplicate, delete | Select a training shape and test one action, then Undo. | The Task 1B tool set is restricted to selection, moving, rotation, deletion and view controls; do not teach mirror/duplicate as Task 1B actions. |
| Vector-Pen, Point Edit, Freehand | Trace a practice circle, move/add/delete an anchor, then Undo. | Teach in the Training Task; drawing tools are unavailable in Task 1B. |
| Zoom in/out, 100%, FIT, Full Screen | Zoom into a practice shape, then FIT to see the whole page. | Changing the view does not resize the panels. Task 1B opens fitted to the page. |
| Reference tabs | Open the primary image; show the separate optional reveal control without opening later references in the guide capture. | Opening an optional reference is recorded in the current app. Stage 2's full arrangement is primary task input. |
| Undo/Redo, Reset Interaction, Clear Workspace | Undo one practice move; show that **Reset Interaction** recovers selection, while **Clear Workspace** removes work. | Use Clear only in practice unless the participant intends to start over. |
| Export and Finish | On a practice task, show where PNG export and Finish appear. | PDF export is currently shown in Stage 3; do not describe it as available in every stage. Finish marks Studio work complete and locks editing for review. |

**Example walkthrough for the Training Task:** (1) open Training Task from the activity rail; (2) place the circle; (3) draw a rough circle with Vector-Pen; (4) use Select & Move and Undo; (5) zoom and return to FIT; (6) select Finish Training. The participant can repeat this exercise. The example should assess only whether the controls can be found and used.

## 3. B · CLO familiarisation before Stage 2

Use an **unrelated practice PDF** with two simple vector rectangles and an agreed practice avatar. Keep this separate from the Stage 2 arrangement and garment. The researcher demonstrates once, then the participant repeats without step-by-step prompting. Record any technical help given during the actual task separately from the participant's design decisions. Reset to a fresh CLO project before beginning Stage 2.

| Sequence | Annotated screenshot | Participant action and practice check |
|---|---|---|
| **B1. Locate the two windows** | `[B1]` 3D window, 2D window, Library, toolbars | Identify where the avatar appears and where editable 2D patterns appear. Rotate the 3D view without moving a pattern. |
| **B2. Load an avatar** | `[B2]` File → Open/Add → Avatar and loaded avatar | Open the agreed `.avt` practice avatar. Check the avatar is visible in 3D. If a different format is supplied, document its exact import route separately. [CLO avatar guide](https://support.clo3d.com/hc/en-us/articles/115002687268-Avatar-AVT-Open-Add-Save). |
| **B3. Import the practice PDF** | `[B3]` File → Import → Adobe (AI/PDF) and import options | Choose the practice PDF, set the **Scale/unit** to match the PDF, then check a known edge length. Confirm that the result is an editable pattern outline rather than only a graphic/reference image; the import options can produce different object types. [CLO PDF import guide](https://support.clo3d.com/hc/en-us/articles/115004273427-2D-Pattern-AI-PDF-Import-Export). |
| **B4. Adjust proportions in 2D** | `[B4]` Transform Pattern selection and dimension/percentage control | Select a practice rectangle with **Transform Pattern**, compare its size with the avatar, and change a known dimension (for example 20 cm to 22 cm) to see how proportional scaling works. Let the participant decide proportions in the assessed task. [CLO Transform Pattern guide](https://support.clo3d.com/hc/en-us/articles/115012381568-Transform-Pattern). |
| **B5. Position around the avatar** | `[B5]` Arrangement Points and `[B5b]` 3D Select/Move Gizmo | Show Arrangement Points, place each practice piece near the avatar, then use **Select/Move** with simulation off to move and rotate one piece. Show how to pull a piece away from the body along the depth axis before simulating. [Arrangement Points](https://support.clo3d.com/hc/en-us/articles/115001999287-Arrange-Pattern-with-Arrangement-Points-Flip-Wrap-Direction), [Gizmo](https://support.clo3d.com/hc/en-us/articles/115000513928-Move-Rotate-Pattern-with-Gizmo). |
| **B6. Join practice edges** | `[B6]` 2D Segment Sewing; `[B6b]` Free Sewing; seam direction marks | Join one edge of each rectangle with **Segment Sewing**. Show **Free Sewing** only for a partial edge; check the direction marks before running simulation. Demonstrate that sewing lines appear in both 2D and 3D. [Segment Sewing](https://support.clo3d.com/hc/en-us/articles/115012381248-Segment-Sewing), [3D Sewing](https://support.clo3d.com/hc/en-us/articles/360007863993-3D-Sewing). |
| **B7. Simulate and adjust** | `[B7]` Simulate control and result in 3D | Start **Simulate** to see the practice pieces drape, stop it to adjust pattern placement, and simulate again. Explain that with simulation on, Select/Move interacts with the draped garment; with it off, the pattern can be repositioned as an arrangement piece. [Simulation](https://support.clo3d.com/hc/en-us/articles/115000304968-Simulation), [3D Select/Move](https://support.clo3d.com/hc/en-us/articles/360000012987-Select-Move-3D). |
| **B8. Save and restart** | `[B8]` save dialog and clean task start | Save the *practice* project, identify where the researcher wants task evidence stored, close the practice, and open the assigned Stage 2 material. The guide should show the exact requested filename/evidence format once the protocol is fixed. |

**CLO practice example:** Import the two-rectangle PDF and a practice avatar. Verify a 20 cm edge; use Transform Pattern to make one edge 22 cm; put the rectangles on opposite sides of the avatar, move one away from the body with the 3D Gizmo, sew one pair of edges, simulate, stop and reposition, then save. The aim is to locate and operate tools. Do not use the assigned garment, its panel arrangement, or its likely seam plan during this exercise.

## 4. Researcher preparation and decisions for the next discussion

Prepare the exact app build, one synthetic/offline training package, annotated screenshots, the CLO version, practice avatar and vector PDF, and a simple record of tool assistance given during assessed work. Pilot the guide with one person who has not used either interface; note where they hesitate or misread a highlighted control.

Please decide these before converting the framework into participant-facing instructions:

1. Should Panel Studio and CLO familiarisation happen **before or after the Pre-test**? That choice can affect what the Pre-test measures.
2. What CLO version, operating system, avatar and PDF will everyone use? Are the supplied PDFs editable pattern outlines or reference graphics?
3. Which Stage 2 evidence is required: CLO project, screenshots, physical photos, or a combination? When should participants upload it?
4. May the researcher give interface help during assessed stages, and how should that help be recorded?
5. What exact words and timing should be used for optional hints and the Stage 3 full-arrangement reveal? The guide should not alter the existing progressive release sequence.

The current V3 cloud implementation can publish Task 1B with optional pre/post tests; the other stages currently use the standalone JSON route. This framework covers the intended full study flow, but the final delivery guide should label the actual route used in a pilot.
