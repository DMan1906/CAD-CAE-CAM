# VektorCAD — Onshape Capabilities Checklist (Part Studio & Assembly Studio)

Document de urmărire independentă a tuturor funcțiilor și capabilităților **Onshape** implementate și verificate în **VektorCAD** (`replicad` / OpenCascade WASM + React Three Fiber + Zustand).

---

## 1. Part Studio — Sketcher 2D & Constrângeri (din Meniurile Sketch Onshape)
- [x] Schiță 2D pe plane de origine (`XY`, `XZ`, `YZ`) — `useCadStore.ts` / `OriginPlanes.tsx`
- [x] Schiță 2D pe orice față planară B-Rep (cu recalculare asociativă a frame-ului) — `evaluator.ts` / `BRepMesh.tsx`
- [x] Schiță 2D pe plan de construcție parametrizat (`OffsetPlaneFeature`) — `sketchBuilder.ts`
- [x] Primitivă 2D: **Line** (`l`) — `SketchCanvas3D.tsx`
- [x] Primitivă 2D: **Midpoint line**, **Corner rectangle**, **Tangent arc**, **Center point arc** (`computeMidpointLineEndpoints`, `computeCornerRectangle`, `computeCenterPointArc`, `computeTangentArcFromPoint` verificate `verify_refine_w13.mjs`) — `planeMath.ts` / `SketchCanvas3D.tsx`
- [x] Primitivă 2D: **Center point rectangle** (`r`) — `SketchCanvas3D.tsx`
- [x] Primitivă 2D: **Aligned rectangle** (dreptunghi rotit `rotationDeg`, extrudat verificat `verify_refine_w10.mjs`) — `SketchCanvas3D.tsx` / `sketchBuilder.ts`
- [x] Primitivă 2D: **Center point circle** (`c`) — `SketchCanvas3D.tsx`
- [x] Primitivă 2D: **3 point circle** (`computeCircleFromThreePoints`, verificat) — `planeMath.ts` / `SketchCanvas3D.tsx`
- [x] Primitivă 2D: **Ellipse** (`rx`, `ry`, `drawEllipse`) — `sketchBuilder.ts` / `SketchCanvas3D.tsx`
- [x] Primitivă 2D: **3 point arc** (`a`) — `SketchCanvas3D.tsx` / `planeMath.ts`
- [x] Primitivă 2D: **Elliptical arc** (`elliptical-arc`, eșantionare + DXF verificate) — `planeMath.ts` / `dxfExport.ts`
- [x] Primitivă 2D: **Conic** (Bézier rațională `rho`, eșantionare verificată) — `planeMath.ts` / `sketchBuilder.ts`
- [x] Primitivă 2D: **Inscribed polygon** (`3–24` laturi, `drawPolysides`) — `sketchBuilder.ts` / `SketchCanvas3D.tsx`
- [x] Primitivă 2D: **Circumscribed polygon** (raport arie circumscris/înscris = 4/3 verificat) — `sketchBuilder.ts`
- [x] Primitivă 2D: **Spline** (interpolare B-Spline deschisă sau închisă, `drawPointsInterpolation`) — `sketchBuilder.ts` / `SketchCanvas3D.tsx`
- [x] Primitivă 2D: **Bezier** (închis, extrudat verificat) — `planeMath.ts` / `sketchBuilder.ts`
- [x] **Spline control point** (`insertControlPointOnCurve`, verificat 5→6 puncte) — `planeMath.ts` / `SketchToolbarOverlay.tsx`
- [x] Primitivă 2D: **Point** (ignorat la profil solid, export DXF `POINT` verificat) — `dxfExport.ts`
- [x] Primitivă 2D: **Text** (extrudabil fără avertismente + DXF `TEXT` verificat) — `sketchBuilder.ts` / `dxfExport.ts`
- [x] **Use** (`u` — proiectare muchii B-Rep 3D în schița 2D curentă)
- [x] **Intersection** (tăiere mesh B-Rep 3D cu planul schiței și proiecție segmente 2D, verificată) — `sketchModifiers.ts` / `SketchToolbarOverlay.tsx`
- [x] **Sketch Corner Fillet** pe colțuri de dreptunghi (`cornerRadius`) — `sketchBuilder.ts` / `PropertiesPanel.tsx`
- [x] **Sketch Fillet (2 lines)** (`Shift+F` — racordare arc tangent între 2 linii selectate)
- [x] **Sketch Chamfer** (teșire între 2 linii selectate + corner chamfer)
- [x] **Trim** (`m` — decupare segment între intersecții)
- [x] **Extend** (`x` — extindere linie până la cel mai apropiat segment/cerc)
- [x] **Split** (împărțire linie / arc / cerc în 2 entități)
- [x] **Smart Dimension** în viewport 3D (Line, Rect W/H, Circle R/Ø, Arc R, Polygon, Ellipse, Slot) cu formule matematice — `SketchCanvas3D.tsx`
- [x] Variabile locale de schiță (`SketchVariable`) și legare dinamică (`$var`) — `PropertiesPanel.tsx`
- [x] Constrângeri 2D pe o entitate (`Horizontal` / `Vertical`) prin solver Newton-Raphson — `newtonSolver.ts`
- [x] Constrângeri 2 entități: **Parallel**, **Perpendicular**, **Equal**, **Coincident** — `SketchCanvas3D.tsx` / `newtonSolver.ts`
- [x] Constrângeri 2D avansate: **Concentric**, **Tangent (`t`)**, **Midpoint**, **Normal**, **Symmetric**, **Fix**
- [x] Constrângeri avansate curbe/3D: **Pierce**, **Curvature**, **Equal curvature** (verificate în `newtonSolver.ts`) — `newtonSolver.ts` / `SketchToolbarOverlay.tsx`
- [x] Afișare schiță: **Show constraints / Show expressions** (badge-uri constrângeri & toggle expresii/numerice) — `SketchCanvas3D.tsx` / `SketchToolbarOverlay.tsx`
- [x] Unelte modificare schiță 2D: **Offset 2D** (`o`), **Mirror 2D (U/V)** și **Pattern 2D (Linear/Circular)** — `planeMath.ts` / `SketchToolbarOverlay.tsx`
- [x] **Transform 2D** (translație & rotație interactivă pe entități 2D selectate)
- [x] Primitivă 2D: **Slot** (canal capsulă cu arce tangențiale) — `sketchBuilder.ts` / `SketchCanvas3D.tsx`
- [x] Randare vizuală distinctă cu linie punctată (`LineDashedMaterial`) pentru geometrie **Construction** — `SketchCanvas3D.tsx`
- [x] Grid Snap + Vertex/Origin Snap + Dragging direct pe puncte/centre — `SketchCanvas3D.tsx`
- [x] Export schiță 2D către `.DXF` (AutoCAD R12) — `dxfExport.ts`
- [x] **Insert DXF** (DWG neimplementat) (import geometrie 2D din `.dxf` direct în schița activă)
- [x] **Insert image** (`SketchImageOverlay` pe planul schiței) — `SketchToolbarOverlay.tsx` / `SketchCanvas3D.tsx`

## 2. Part Studio — Plane & Geometrie de Referință
- [x] Plane de origine interactive (`XY` Top, `XZ` Front, `YZ` Right) cu vizibilitate individuală — `OriginPlanes.tsx`
- [x] **Construction / Offset Plane** față de origine sau față planară, cu `offsetMm` și `angleDeg` (Tilt U/V) — `evaluator.ts`

## 3. Part Studio — Generare Solide 3D (Create)
- [x] **Extrude** (`New` / `Union` / `Cut`, `Symmetric`, `Reverse`) — `sketchBuilder.ts`
- [x] **Extrude Draft Angle** și **Extrude Twist Angle** — `sketchBuilder.ts`
- [x] **Extrude Cut** (`Blind` & `Through All`) — `evaluator.ts`
- [x] **Revolve** (`1°–360°`, axe `U`/`V`/`X`/`Y`/`Z`, `axisOffsetMm`, `New`/`Union`/`Cut`) — `sketchBuilder.ts`
- [x] **Loft** între 2+ schițe (opțiune `Ruled` / Smooth, `New`/`Union`/`Cut`) — `sketchBuilder.ts`
- [x] **Sweep** profil închis pe traiectorie 2D/3D deschisă sau închisă (opțiune `Frenet`) — `sketchBuilder.ts`
- [x] **Helix / Spiral Solid** (arc elicoidal B-Rep `makeHelix` + `genericSweep`, pas, înălțime, rază sârmă, stânga/dreapta) — `evaluator.ts`
- [x] **Rib** (nervură structurală din schiță de linii/arce, grosime + adâncime) — `evaluator.ts`
- [x] Primitive directe parametrice: **Box** & **Cylinder** — `evaluator.ts`

## 4. Part Studio — Modificare & Detaliere (Modify)
- [x] **Fillet** pe muchii B-Rep (`Picked Edges`, `Top`, `Bottom`, `Vertical`, `All`) — `evaluator.ts`
- [x] **Chamfer** pe muchii B-Rep (`Picked Edges`, `Top`, `Bottom`, `Vertical`, `All`) — `evaluator.ts`
- [x] **Shell** (scobire perete subțire, `Top`, `Bottom`, `Picked Faces`, `Closed`, inward/outward) — `evaluator.ts`
- [x] **Selecție interactivă 3D pe Fețe (Face Picker cu Rollback)** pentru `Shell`, `Draft` și `Move Face` — `BRepMesh.tsx` / `ViewportContextBar.tsx`
- [x] **Draft** (înclinare fețe laterale sau alese față de plan neutru `XY`/`XZ`/`YZ`) — `evaluator.ts`
- [x] **Engineering Hole** (`Simple`, `Counterbore`, `Countersunk` cu unghi, `Blind`/`Through All`) — `evaluator.ts`
- [x] **Move Face / Offset Face** (extindere sau retragere directă a fețelor selectate B-Rep) — `evaluator.ts` / `PropertiesPanel.tsx`
- [x] **Split Part** cu plan (`Keep Both`, `+Side`, `-Side`) — `evaluator.ts`

## 5. Part Studio — Multiplicare, Multi-Body & Transformări
- [x] **Linear Pattern** 1D / 2D (`New` sau `Union`) — `evaluator.ts`
- [x] **Circular Pattern** radial (`count`, `totalAngleDeg`, `equalSpacing`, `New`/`Union`) — `evaluator.ts`
- [x] **Mirror** solid față de `XY`/`XZ`/`YZ` sau `OffsetPlane` (`New`/`Union`) — `evaluator.ts`
- [x] **Boolean Multi-Body** (`Union`, `Subtract`, `Intersect` + `Keep Tools`) — `evaluator.ts`
- [x] **Transform** (`Translate`, `Rotate`, `Scale`, `in-place` sau `Copy Body`) — `evaluator.ts`

## 6. Part Studio — Arbore Parametric, Rollback, Variabile & Configurații
- [x] Istoric imutabil Undo / Redo (`50` pași, `Ctrl+Z` / `Ctrl+Shift+Z`) — `useCadStore.ts`
- [x] Reordonare, Suprimare (Suppress/Unsuppress) și Ștergere noduri din arbore — `FeatureTreePanel.tsx`
- [x] Proveniență fețe & muchii + dublu-click în 3D pentru editarea feature-ului proprietar — `BRepMesh.tsx`
- [x] Variabile Globale & expresii matematice (`plate_w`, `boss_r * 0.5625`, `sin`/`cos`/`min`/`max`) — `expressionEval.ts`
- [x] **Interactive Rollback Bar** în Feature Tree (rulare înapoi la orice feature + inserare feature-uri la poziția barei + „Roll to End”) — `FeatureTreePanel.tsx` / `useCadStore.ts`
- [x] **Part Studio Configurations Table** (preseturi parametrice comutabile cu 1 click în `ParametersDrawer`) — `ParametersDrawer.tsx` / `useCadStore.ts`

## 7. Assembly Studio — Mates (9 tipuri + limite + animație)
- [x] **Fastened** (`0 DOF`) — `mateSolver.ts`
- [x] **Revolute** (`1 DOF` rotație + `angleDeg` + limite `Min`/`Max`) — `mateSolver.ts`
- [x] **Slider** (`1 DOF` translație + `travelMm` + limite `Min`/`Max`) — `mateSolver.ts`
- [x] **Planar** (`3 DOF` plan comun + offset) — `mateSolver.ts`
- [x] **Cylindrical** (`2 DOF` rotație + translație axială) — `mateSolver.ts`
- [x] **Pin Slot** (`2 DOF` alunecare + rotație) — `mateSolver.ts`
- [x] **Ball** (`3 DOF` articulație sferică) — `mateSolver.ts`
- [x] **Parallel** (`4 DOF` aliniere normale/axe) — `mateSolver.ts`
- [x] **Tangent** (tangență cilindru-plan și cilindru-cilindru) — `mateSolver.ts`
- [x] Compatibilitate `Coincident` / `Concentric` / `Offset` + **Animare Cinematică 60 FPS** — `AssemblyViewport.tsx`
- [x] **3D Mate Connector Triads** (axe RGB + inel de origine vizualizate în 3D la crearea/selectarea Mate-urilor) — `AssemblyViewport.tsx`

## 8. Assembly Studio — Relații Cinematice, Grupuri, Pattern-uri & Vizibilitate
- [x] **Assembly Group** (blocare rigidă poziții relative între piese) — `mateSolver.ts`
- [x] **Assembly Pattern** (`Linear` & `Circular` cu propagare în BOM și Export) — `mateSolver.ts`
- [x] **Assembly Relations:** **Gear**, **Rack & Pinion**, **Screw** și **Linear** (cuplare cinematică între mate-uri) — `mateSolver.ts` / `AssemblyPropertiesPanel.tsx`
- [x] **Vizibilitate & Aspect Instanțe:** `Hide/Show`, `Ghost/Transparent`, `Isolate` și **`Replicate`** (duplicare rapidă instanță) — `AssemblyTreePanel.tsx` / `useCadStore.ts`

## 9. Assembly Studio — Analiză, Exploded View & BOM
- [x] **Exploded View** interactiv (slider `0–100%` + linii punctate de trasare) — `AssemblyViewport.tsx`
- [x] **Bill of Materials (BOM)** agregat pe `Part ID` + `Material` + **Export CSV** — `BomDrawer.tsx`
- [x] **B-Rep Interference Detection** (calcul exact OpenCascade `intersect` + volum de coliziune `mm³` între instanțele din asamblare) — `evaluator.ts` / `cad.worker.ts`

## 10. Inspecție, Vizualizare 3D & Import/Export
- [x] **Section View 3D dinamic** (`XY`/`XZ`/`YZ`, slider offset, flip, `localClippingEnabled`) — `SectionViewOverlay.tsx`
- [x] **Measure Tool interactiv** (distanță 3D, `ΔX/ΔY/ΔZ`, unghi fețe/axe, lungime muchie, `Ø` cilindru) — `MeasureOverlay.tsx`
- [x] **Materiale & Masă B-Rep** (7 materiale presetate, densitate, volum, masă `g`/`kg`) — `materials.ts`
- [x] **ViewCube Z-up**, Perspectivă / Ortografică, Shaded + Edges / Shaded / Wireframe — `ViewCube.tsx` / `CameraRig.tsx`
- [x] Export **`.STEP`**, **`.STL`** (Part Studio + Assembly) și **`.DXF`** (Schițe 2D) — `cad.worker.ts`
- [x] Import **`.STEP` / `.STL`** direct în Part Studio ca solid B-Rep (`importSTEP` / `importSTL`) — `cad.worker.ts` / `TopToolbar.tsx`
- [x] **Live Demo Presets & In-App Capabilities Drawer** (încărcare instantă exemple complete + vizualizator checklist integrat în UI) — `demoPresets.ts` / `CapabilitiesModal.tsx`

---

## 11. Part Studio — Solid Creation, Detailing & Threads (din Toolbar Onshape)
- [x] **Thicken** (îngroșare fețe B-Rep selectate pe normală, `symmetric`, `New`/`Union`/`Cut`) — `evaluator.ts` / `PropertiesPanel.tsx`
- [x] **Enclose** (închidere/combinare corpuri delimitatoare într-un solid nou) — `evaluator.ts` / `PropertiesPanel.tsx`
- [x] **Face blend** (racordare între seturi de fețe/muchii adiacente B-Rep) — `evaluator.ts` / `PropertiesPanel.tsx`
- [x] **Body draft** (înclinare completă a corpului față de planul de separație `partingPlane`, cu `bothSides`) — `evaluator.ts` / `PropertiesPanel.tsx`
- [x] **External thread** (filet metric/helicoidal exterior B-Rep 3D cu pas, lungime și adâncime filet) — `evaluator.ts` / `PropertiesPanel.tsx`

## 12. Part Studio — Patterns, Direct Face Editing & Multi-Body (din Toolbar Onshape)
- [x] **Curve pattern** (multiplicare solid de-a lungul unei curbe/schițe 2D/3D cu aliniere la tangentă) — `evaluator.ts` / `PropertiesPanel.tsx`
- [x] **Wrap** (înfășurare profil 2D pe o față cilindrică B-Rep cu embosare/decupare) — `evaluator.ts` / `TopToolbar.tsx`
- [x] **Decal** (proiectare etichetă/textură pe o față 3D) — `evaluator.ts` / `CadViewport.tsx`
- [x] **Delete part** (eliminare explicită a unui corp din arborele multi-body) — `evaluator.ts` / `PropertiesPanel.tsx`
- [x] **Composite part** (grupare mai multe corpuri într-un singur compozit B-Rep) — `evaluator.ts` / `PropertiesPanel.tsx`
- [x] **Modify fillet** (modificare rază fillet sau înlocuire cu teșire chamfer) — `evaluator.ts` / `TopToolbar.tsx`
- [x] **Delete face** (ștergere/ajustare directă față B-Rep cu reînchidere topologică `heal`) — `evaluator.ts` / `TopToolbar.tsx`
- [x] **Replace face** (înlocuire/tăiere față la plan țintă `offsetMm`) — `evaluator.ts` / `TopToolbar.tsx`

## 13. Part Studio — Surface Modeling Tools (din Meniul Surface Onshape)
- [x] **Offset surface** (decalare suprafață din fețe B-Rep selectate) — `evaluator.ts` / `AdvancedFeatureInspectors.tsx`
- [x] **Boundary surface** (generare suprafață netedă delimitată de schițe/profile) — `evaluator.ts`
- [x] **Fill** (umplere suprafață din buclă închisă de schiță/muchii) — `evaluator.ts`
- [x] **Move boundary** (extindere/scalare margini ale unei suprafețe/corp) — `evaluator.ts`
- [x] **Ruled surface** (suprafață riglată între două schițe/profile) — `evaluator.ts`
- [x] **Mutual trim** (tăiere reciprocă între două corpuri/suprafețe intersectate) — `evaluator.ts`
- [x] **Constrained surface** (suprafață constrânsă pe profile/domeniu țintă) — `evaluator.ts`

## 14. Part Studio — 3D Curves (din Meniul Helix / Curves Onshape)
- [x] **3D fit spline** (curbă B-Spline 3D prin puncte din spațiu, cu opțiune pipe/wire) — `evaluator.ts` / `AdvancedFeatureInspectors.tsx`
- [x] **Projected curve** (proiecție curbă 3D pe cilindru parametrizat) — `evaluator.ts`
- [x] **Bridging curve** (curbă Bézier 3D de racord între două capete/puncte) — `evaluator.ts` / `AdvancedFeatureInspectors.tsx`
- [x] **Composite curve** (combinare segmente/puncte într-o buclă continuă 3D) — `evaluator.ts`
- [x] **Intersection curve** (contur 3D rezultat din secțiunea corpului) — `evaluator.ts`
- [x] **Trim curve** (tăiere sub-domeniu `[tStart..tEnd]` pe curba 3D) — `evaluator.ts`
- [x] **Isocline** (curbă de pantă constantă pe suprafață cilindrică/conică) — `evaluator.ts`
- [x] **Offset curve** (decalare curbă 3D pe direcție normală) — `evaluator.ts`
- [x] **Isoparametric curve** (curbă U/V pe suprafață cilindrică) — `evaluator.ts`
- [x] **Edit curve** (ajustare puncte de control pe curba 3D existentă) — `evaluator.ts`
- [x] **Routing curve** (traseu 3D poligonal / ortogonal de tip cablaj/țeavă) — `evaluator.ts` / `AdvancedFeatureInspectors.tsx`

## 15. Part Studio — Referințe, Variabile & Derived (din Toolbar Onshape)
- [x] **Part Studio Mate connector** (conector triaxial implicit definit în Part Studio, poziție + rotație) — `evaluator.ts` / `AdvancedFeatureInspectors.tsx`
- [x] **Query variable** (variabilă parametrică măsurată dinamic din geometria B-Rep: volum, arie, bounding box) — `evaluator.ts` / `AdvancedFeatureInspectors.tsx`
- [x] **Derived** (import asociativ al unui corp din bibliotecă/Part Studio cu scalare & poziționare) — `evaluator.ts` / `TopToolbar.tsx`
- [x] **Tag profile** (etichetare profil/schiță cu metadate standard ISO pentru Frames/Weldments) — `evaluator.ts` / `TopToolbar.tsx`

## 16. Part Studio — Frames / Weldments
- [x] **Frame** (extrudare/sweep profile structurale standard: Square Tube, Rect Tube, Round Pipe, C-Channel, L-Angle, I-Beam pe schiță) — `evaluator.ts` / `AdvancedFeatureInspectors.tsx`
- [x] **Frame trim** (tăiere/îmbinare `miter`/`butt` a barelor de structură verificată prin reducere volum) — `evaluator.ts`
- [x] **Gusset** (plăcuțe triangulare de rigidizare la colțurile cadrului) — `evaluator.ts`
- [x] **End cap** (capace de închidere pe capetele țevilor/profilelor) — `evaluator.ts`
- [x] **Cut list** (calcul automat lungime totală de tăiere pe profil structural) — `evaluator.ts` / `AdvancedFeatureInspectors.tsx`

## 17. Part Studio — Sheet Metal & Flex PCB (din Meniul Sheet Metal Onshape)
- [x] **Sheet metal model** (tablă de bază cu grosime `t`, rază de îndoire `R` și factor `K` + calcul desfășurată) — `evaluator.ts` / `AdvancedFeatureInspectors.tsx`
- [x] **Flange** (îndoire flanșe parametrice pe muchiile tablei cu unghi și rază de îndoire) — `evaluator.ts`
- [x] **Hem** (bordurare/îndoire dublă de protecție pe marginea flanșei) — `evaluator.ts`
- [x] **Tab** (ureche/adaos coplanar adăugat pe marginea tablei) — `evaluator.ts`
- [x] **Bend** (îndoire pe linie de îndoire definită `subMode: 'bend'`) — `evaluator.ts`
- [x] **Jog** (decalare în treaptă dublă a tablei `subMode: 'jog'`) — `evaluator.ts`
- [x] **Form** (ștanțare/rib de rigidizare pe tablă `subMode: 'form'`) — `evaluator.ts`
- [x] **Sheet metal loft** (tranziție scoică desfășurabilă din tablă `subMode: 'sm-loft'`) — `evaluator.ts`
- [x] **Make joint** (definire îmbinare/colț `subMode: 'make-joint'`) — `evaluator.ts`
- [x] **Corner** (ajustare colț între flanșe adiacente `subMode: 'corner'`) — `evaluator.ts`
- [x] **Bend relief** (degajare tehnologică la baza îndoirii `subMode: 'bend-relief'`) — `evaluator.ts`
- [x] **Corner break** (teșire / rotunjire colțuri ascuțite ale tablei) — `evaluator.ts`
- [x] **Finish sheet metal model** (bifă `finished` + înghețare desfășurată) — `evaluator.ts` / `AdvancedFeatureInspectors.tsx`
- [x] **Flex PCB model** (sub-tip model flexibil multistrat `subMode: 'flex-pcb'`) — `evaluator.ts`
- [x] **Finish flex PCB model** (finalizare model Flex PCB cu `finished`) — `evaluator.ts`

## 18. Part Studio — Custom Features & Productivity (din Toolbar Onshape)
- [x] **Spur gear** (roată dințată cilindrică cu dantură evolventă parametrică: modul `m`, număr dinți `z`, unghi presiune `α`, gaură centrală) — `evaluator.ts` / `AdvancedFeatureInspectors.tsx`
- [x] **Fill pattern** (rețea automată hexagonală/grid/staggered în interiorul unei limite — găuri fagure sau bosaje) — `evaluator.ts` / `AdvancedFeatureInspectors.tsx`
- [x] **Add custom features** (FeatureScript / generator parametric personalizat extensibil în arbore) — `evaluator.ts` / `AdvancedFeatureInspectors.tsx`
- [x] **Search tools... (`Alt+/`)** (paletă globală de căutare rapidă comenzi Part Studio & Assembly Studio) — `CommandSearchModal.tsx` / `TopToolbar.tsx`

---

## 19. Assembly Studio — Lista completă Onshape (din toolbar Assembly + documentație)
Stare reală față de VektorCAD (`[x]` = implementat și verificat anterior; `[ ]` = neimplementat încă).
- [x] **Insert** (piese/sub-ansambluri din bibliotecă / Part Studio) — `TopToolbar.tsx`
- [x] **Fastened mate** — `mateSolver.ts`
- [x] **Revolute mate** (+ limite) — `mateSolver.ts`
- [x] **Slider mate** (+ limite) — `mateSolver.ts`
- [x] **Planar mate** — `mateSolver.ts`
- [x] **Cylindrical mate** — `mateSolver.ts`
- [x] **Pin slot mate** — `mateSolver.ts`
- [x] **Ball mate** — `mateSolver.ts`
- [x] **Parallel mate** — `mateSolver.ts`
- [x] **Tangent mate** — `mateSolver.ts`
- [x] **Width mate** (centrare între două fețe `referenceA`/`referenceA2`) — `mateSolver.ts`
- [x] **Group** (blocare relativă instanțe) — `mateSolver.ts`
- [x] **Relații:** Gear, Rack & pinion, Screw, Linear — `mateSolver.ts`
- [x] **Linear / Circular pattern** de instanțe — `mateSolver.ts`
- [x] **Replicate** (duplicare instanță) — `useCadStore.ts`
- [x] **Hide / Ghost / Isolate**, **Exploded view**, **BOM + CSV**, **Interference** — implementate
- [x] **Mate connector** (triade 3D) — `AssemblyViewport.tsx`
- [x] **Assembly Mirror** (instanțe oglindite față de `XY`/`XZ`/`YZ`, cu `scale` reflectat) — `mateSolver.ts` / `AssemblyViewport.tsx`
- [x] **Curve pattern / Fill pattern** în asamblare — `mateSolver.ts` / `TopToolbar.tsx`
- [x] **Mate values / Named positions** (poziții cinematice salvate & restaurate) — `useCadStore.ts` / `AssemblyPropertiesPanel.tsx`
- [x] **Create Part Studio in context** (`In Context` ghost assembly reference overlay în `CadViewport.tsx`) — `CadViewport.tsx` / `TopToolbar.tsx`
- [x] **Fixed / Unfix, Move/Rotate component** dedicat (triadă interactivă `<TransformControls>`) — `AssemblyViewport.tsx`
- [x] **Mate limits animate pe timeline / Motion study** (`interpolateNamedPositions` + Play/Pause/Scrub) — `mateSolver.ts` / `AssemblyPropertiesPanel.tsx`
- [x] **Configurations & Variables** de asamblare (`AssemblyConfiguration` + `applyAssemblyConfiguration`) — `useCadStore.ts` / `AssemblyPropertiesPanel.tsx`
- [x] **Assembly features** (Cut/Hole B-Rep la nivel de asamblare `evaluateAssemblyCutFeature`) — `evaluator.ts` / `AssemblyPropertiesPanel.tsx`
- [x] **Drawings / Render Studio** (`DrawingStudioModal.tsx` cu 4 vederi ortogonale+izometrică SVG/Print ISO A3 + `RenderStudioModal.tsx` cu preseturi iluminare & capture PNG) — `drawingProjection.ts` / `RenderStudioModal.tsx`

---

## 20. Multi-File Workspace, Project Persistence & Final UI Polish
- [x] **Multi-Tab Part Studio & Assembly Workspace** (creare, duplicare, redenumire inline, închidere și comutare independentă a tab-urilor de lucru cu cache B-Rep separat în Web Worker) — `DocumentTabsBar.tsx` / `useCadStore.ts` / `cad.worker.ts`
- [x] **Project File Save / Open / Merge Multiple Files (`.vcad.json`, `Ctrl+S`)** (serializare v2, validare schemă și îmbinare multi-fișier cu remapare automată a ID-urilor și legăturilor cross-tab) — `projectFiles.ts` / `DocumentTabsBar.tsx` / `App.tsx`
- [x] **Browser Autosave & Restore** (salvare automată debounced în `localStorage` sub `vektorcad.workspace.v2` și indicator în bară) — `projectFiles.ts` / `useCadStore.ts` / `StatusBar.tsx`
- [x] **Multi-File STEP / STL Batch Import** (selecție multiplă de fișiere CAD la import cu generare succesivă a corpurilor B-Rep în studiu) — `TopToolbar.tsx`
- [x] **Cross-Tab Assembly Insert, BOM & STEP/STL Export** (inserare piese din orice Part Studio tab în orice Assembly tab + expandare BOM și export complet incluzând Mirrors) — `AssemblyTreePanel.tsx` / `BomDrawer.tsx` / `TopToolbar.tsx` / `cad.worker.ts`
- [x] **Detailing, Direct Edit, Surface, Curve 3D, Sheet Metal & Frame Full Inspectors** (selectori interactivi fețe/muchii pentru `face-blend`, `modify-fillet`, `delete-face`, `replace-face`, `decal`; redenumire inline în Feature Tree; upload & randare 3D Decal texturat cu orientare pe fața țintă; controale numerice 2D inline și manager Reference Images; inspectori compleți Assembly Mirrors, Features, Curve/Fill Patterns & Width Mate) — `FeatureTreePanel.tsx` / `BRepMesh.tsx` / `ViewportContextBar.tsx` / `AdvancedFeatureInspectors.tsx` / `CadViewport.tsx` / `SketchToolbarOverlay.tsx` / `PropertiesPanel.tsx` / `AssemblyTreePanel.tsx` / `AssemblyPropertiesPanel.tsx`
