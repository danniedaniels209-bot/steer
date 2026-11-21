# STEER Mobile Route Plan — Antigravity (55 Final Master Screens + 2 Utility Screens)

All routes live under `steer/mobile/src/app/` (Expo Router, SDK 58) and match the prototype routes in `docs/design/app/screens/antigravity.js` and the approved master images in `docs/design/screens-final/`.

- **No fake data, no people names, no pre-filled sample inputs.**
- **Currency:** Naira (`₦`, `U+20A6`) only.
- **Data layer:** Screens only render and dispatch through `src/api/{shop,money,learn,plan,make,find}.ts` (with offline-first reads via `src/offline/store.ts` where `SYNC_TABLES` exist).

---

## 1. Shop (15 master screens)

| ID | Master Image (`docs/design/screens-final/`) | Prototype Route | Expo Router File (`steer/mobile/src/app/`) | Data Module (`src/api/`) | Bottom Tab |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `S23` | `S23-Shop-root.jpg` | `#/shop` | `src/app/(tabs)/shop.tsx` | `shop.ts` (`shopToday`, `shopReports`, `listSales`, `listCarts`) | `shop` |
| `S24` | `S24-Sale-POS.jpg` | `#/shop/sale` | `src/app/shop/sale/index.tsx` | `shop.ts` (`listProducts`, `lookupProduct`, `getShopProfile`, `holdCart`, `recordSale`) | `shop` |
| `N30` | `N30-Product-detail-editor.jpg` | `#/shop/product/:id` | `src/app/shop/product/[id].tsx` | `shop.ts` (`listProducts`, `saveProduct`, `updateProductPrice`, `draftProductPromoPost`) | `shop` |
| `S25` | `S25-Stock.jpg` | `#/shop/stock` | `src/app/shop/stock.tsx` | `shop.ts` (`listProducts`, `listStockMovements`, `adjustStock`) | `shop` |
| `S85` | `S85-Batches.jpg` | `#/shop/batches` | `src/app/shop/batches.tsx` | `shop.ts` (`listBatches`, `createBatch`, `createPromotion`) | `shop` |
| `S86` | `S86-Stocktake.jpg` | `#/shop/stocktake` | `src/app/shop/stocktake.tsx` | `shop.ts` (`listProducts`, `listStocktakes`, `postStocktake`) | `shop` |
| `N33` | `N33-Suppliers-PO.jpg` | `#/shop/suppliers` | `src/app/shop/suppliers.tsx` | `shop.ts` (`shopToday`, `listSuppliers`, `createSupplier`, `listPurchaseOrders`, `createPurchaseOrder`, `submitPurchaseOrder`, `suggestReorder`) | `shop` |
| `S26` | `S26-Debtors.jpg` | `#/shop/debtors` | `src/app/shop/debtors.tsx` | `shop.ts` (`listDebtors`, `createCustomer`, `recordCustomerPayment`, `draftShopMessage`) | `shop` |
| `S90` | `S90-Shop-reports.jpg` | `#/shop/reports` | `src/app/shop/reports.tsx` | `shop.ts` (`shopReports`, `shopProductReports`, `exportProductsCsv`, `exportSalesCsv`) | `shop` |
| `S88` | `S88-Held-carts.jpg` | `#/shop/carts` | `src/app/shop/carts.tsx` | `shop.ts` (`listCarts`, `resumeCart`, `cancelCart`, `draftShopMessage`) | `shop` |
| `S89` | `S89-Catalogue-orders.jpg` | `#/shop/orders` | `src/app/shop/orders.tsx` | `shop.ts` (`listCatalogOrders`, `fulfillCatalogOrder`, `cancelCatalogOrder`, `draftShopMessage`) | `shop` |
| `S87` | `S87-Return-refund.jpg` | `#/shop/returns` | `src/app/shop/returns.tsx` | `shop.ts` (`listSales`, `listReturns`, `refundSale`, `voidSale`) | `shop` |
| `N31` | `N31-Sale-history-receipt.jpg` | `#/shop/sales` & `#/shop/sale/:id` | `src/app/shop/sales.tsx` & `src/app/shop/sale/[id].tsx` | `shop.ts` (`listSales`, `getSale`, `getSaleReceipt`, `refundSale`) | `shop` |
| `N32` | `N32-Shop-configuration.jpg` | `#/shop/config` | `src/app/shop/config.tsx` | `shop.ts` (`getShopProfile`, `updateShopProfile`, `openShift`, `closeShift`, `listPromotions`, `listShelfLabels`, `exportProductsCsv`) | `shop` |
| `S84` | `S84-Shop-tools-hub.jpg` | `#/shop/tools` | `src/app/shop/tools.tsx` | `shop.ts` (`openShift`, `closeShift`, `logShopExpense`) | `shop` |

---

## 2. Money (4 master screens)

| ID | Master Image (`docs/design/screens-final/`) | Prototype Route | Expo Router File (`steer/mobile/src/app/`) | Data Module (`src/api/`) | Bottom Tab |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `S32` | `S32-Money-root.jpg` | `#/money` | `src/app/money/index.tsx` | `money.ts` (`financeReport`, `listExpenses`, `listBudgets`, `setBudget`, `listBills`, `createBill`; offline tables: `finance`, `finance_budgets`, `finance_bills`) | `today` |
| `S33` | `S33-Expense-sheet.jpg` | `#/money/expense` | `src/app/money/expense.tsx` | `money.ts` (`logExpense`; offline table: `finance`) | `today` |
| `S65` | `S65-Calculators.jpg` | `#/calculators` | `src/app/calculators/index.tsx` | `money.ts` & `make.ts` (`createDocumentRecord`) | `today` |
| `S66` | `S66-Calculator-result.jpg` | `#/calculators/:type` | `src/app/calculators/[type].tsx` | `money.ts` (`calcLoan`, `calcSavingsGoal`, `calcBreakEven`, `calcRentVsBuy`, `calcQuotation`, `calcShiftPay`, `calcSplitBill`, `exportCalculationPdf`, `exportCalculationSpreadsheet`) | `today` |

---

## 3. Learn (15 master screens)

| ID | Master Image (`docs/design/screens-final/`) | Prototype Route | Expo Router File (`steer/mobile/src/app/`) | Data Module (`src/api/`) | Bottom Tab |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `S34` | `S34-Study-decks.jpg` | `#/learn` & `#/learn/decks` | `src/app/learn/index.tsx` & `src/app/learn/decks.tsx` | `learn.ts` (`listDecks`, `listCards`, `createDeck`; offline tables: `study`, `study_cards`) | `today` |
| `S36B` | `S36B-Learning-goal.jpg` | `#/learn/goal` | `src/app/learn/goal.tsx` | `learn.ts` (`listGoals`, `createGoal`, `addGoalResource`, `replanGoal`) | `today` |
| `S35` | `S35-Review.jpg` | `#/learn/review` | `src/app/learn/review.tsx` | `learn.ts` (`listCards`, `reviewCard`; offline table: `study_cards`) | `today` |
| `S36` | `S36-Exam-plan.jpg` | `#/learn/exam-plan` | `src/app/learn/exam-plan.tsx` | `learn.ts` (`listStudyPlans`, `createStudyPlan`) | `today` |
| `S37` | `S37-Teacher-live-quiz.jpg` | `#/learn/live-host` | `src/app/learn/live-host.tsx` | `learn.ts` (`createShare`, `listShares`) | `today` |
| `S38` | `S38-Join-code.jpg` | `#/learn/join` | `src/app/learn/join.tsx` | `learn.ts` (`joinShare`) | `today` |
| `S39` | `S39-Share-QR.jpg` | `#/learn/share` | `src/app/learn/share.tsx` | `learn.ts` (`createShare`) | `today` |
| `S83` | `S83-Gradebook.jpg` | `#/learn/gradebook` | `src/app/learn/gradebook.tsx` | `learn.ts` (`getGradebook`, `recordGrade`, `draftParentMessage`, `releaseGrades`) | `today` |
| `N25` | `N25-Learning-materials.jpg` | `#/learn/materials` | `src/app/learn/materials.tsx` | `make.ts` (`listDocuments`, `searchDocuments`, `createDocumentRecord`, `deleteDocumentRecord`) | `today` |
| `N26` | `N26-Learning-material-editor.jpg` | `#/learn/material/:id` | `src/app/learn/material/[id].tsx` | `make.ts` & `learn.ts` (`getDocument`, `createDocumentRecord`, `createEducationQuiz`) | `today` |
| `N27` | `N27-Take-quiz.jpg` | `#/learn/quiz/:id` | `src/app/learn/quiz/[id]/index.tsx` | `learn.ts` (`getEducationQuiz`, `markEducationQuiz`) | `today` |
| `N28` | `N28-Quiz-results.jpg` | `#/learn/quiz/:id/results` | `src/app/learn/quiz/[id]/results.tsx` | `learn.ts` (`getEducationQuiz`, `createCard`) | `today` |
| `N29` | `N29-Assignment-preview.jpg` | `#/learn/worksheet/:id` | `src/app/learn/worksheet/[id].tsx` | `learn.ts` (`getWorksheet`, `createShare`) | `today` |
| `S68` | `S68-Student-helpers.jpg` | `#/learn/student-helpers` | `src/app/learn/student-helpers.tsx` | `learn.ts` (`runStudentHelper`) | `today` |
| `S69` | `S69-Teacher-helpers.jpg` | `#/learn/teacher-helpers` | `src/app/learn/teacher-helpers.tsx` | `learn.ts` (`generateLessonPlan`, `generateWorksheet`, `draftMarking`) | `today` |

---

## 4. Plan & Tasks (10 master screens)

| ID | Master Image (`docs/design/screens-final/`) | Prototype Route | Expo Router File (`steer/mobile/src/app/`) | Data Module (`src/api/`) | Bottom Tab |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `N39` | `N39-Day-plan.jpg` | `#/dayplan` | `src/app/dayplan.tsx` | `plan.ts` (`listTasks`, `listEvents`, `listSchedules`, `generatePlanBriefing`, `createTask`, plus `src/dayplan/repository.ts`) | `today` |
| `O-PLAN` | `O-PLAN-To-do-sheet.jpg` | `#/plan/todo` | `src/app/plan/todo.tsx` | `plan.ts` (`listTasks`, `createTask`, `completeTask`; offline table: `tasks`) | `today` |
| `S42` | `S42-Calendar.jpg` | `#/plan/calendar` | `src/app/plan/calendar.tsx` | `plan.ts` (`listEvents`, `findFreeSlots`; offline table: `calendar`) | `today` |
| `S15` | `S15-Event-detail.jpg` | `#/plan/event/:id` | `src/app/plan/event/[id].tsx` | `plan.ts` (`getEvent`, `createEvent`, `updateEvent`, `deleteEvent`, `checkLeaveNow`; offline table: `calendar`) | `today` |
| `S44` | `S44-Habits.jpg` | `#/plan/habits` | `src/app/plan/habits.tsx` | `plan.ts` (`listHabits`, `createHabit`, `logHabit`, `habitStats`; offline tables: `habits`, `habit_logs`) | `today` |
| `S45` | `S45-Trips.jpg` | `#/plan/trips` | `src/app/plan/trips.tsx` | `plan.ts` (`listTrips`, `createTrip`, `generatePackingList`) | `today` |
| `N04` | `N04-Tasks-lists.jpg` | `#/tasks` & `#/plan/tasks` | `src/app/tasks.tsx` & `src/app/plan/tasks.tsx` | `plan.ts` (`listTasks`, `createTask`; offline table: `tasks`) | `today` |
| `N05` | `N05-Task-detail.jpg` | `#/plan/task/:id` | `src/app/plan/task/[id].tsx` | `plan.ts` (`getTask`, `createTask`, `completeTask`; offline table: `tasks`) | `today` |
| `N06` | `N06-Reminders-watches.jpg` | `#/plan/reminders` | `src/app/plan/reminders.tsx` | `plan.ts` (`listSchedules`, `createTask`) | `today` |
| `S47` | `S47-Opportunities.jpg` | `#/plan/opportunities` | `src/app/plan/opportunities.tsx` | `plan.ts` (`listOpportunities`, `updateOpportunityStatus`, `createOpportunityWatch`, `checkOpportunityWatches`) | `today` |

---

## 5. Make & Docs (7 master screens)

| ID | Master Image (`docs/design/screens-final/`) | Prototype Route | Expo Router File (`steer/mobile/src/app/`) | Data Module (`src/api/`) | Bottom Tab |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `S41` | `S41-Content-studio.jpg` | `#/make` | `src/app/make/index.tsx` | `make.ts` (`listContentDrafts`, `repurposeContent`, `publishContent`; offline table: `drafts`) | `today` |
| `S70` | `S70-Content-helpers.jpg` | `#/make/helpers` | `src/app/make/helpers.tsx` | `make.ts` (`repurposeContent`, `splitThread`, `planContentCalendar`, `findFreeImages`, `createDocumentRecord`) | `today` |
| `S73` | `S73-Create-image.jpg` | `#/make/image` | `src/app/make/image.tsx` | `make.ts` (`imageOptions`, `listImages`, `generateImage`) | `today` |
| `S40` | `S40-Templates-invoices.jpg` | `#/make/templates` | `src/app/make/templates.tsx` | `make.ts` (`getTemplateProfile`, `updateTemplateProfile`, `listTemplates`, `listTemplateDocuments`, `fillTemplate`, `createGeneratedDocument`) | `today` |
| `N10` | `N10-Documents-library.jpg` | `#/docs` & `#/documents` | `src/app/docs/index.tsx` & `src/app/documents.tsx` | `make.ts` (`listDocuments`, `searchDocuments`, `createDocumentRecord`, `deleteDocumentRecord`) | `today` |
| `N11` | `N11-Document-detail.jpg` | `#/docs/:id` | `src/app/docs/[id].tsx` | `make.ts` & `learn.ts` (`getDocument`, `deleteDocumentRecord`, `createGeneratedDocument`, `createEducationQuiz`) | `today` |
| `S74` | `S74-Files-spreadsheets.jpg` | `#/files` | `src/app/files.tsx` | `make.ts` (`listFiles`, `createGeneratedDocument`, `createGeneratedSpreadsheet`, `extractTablesToSpreadsheet`) | `today` |

---

## 6. Find & Tools (4 master screens + 2 utility screens)

| ID | Master Image (`docs/design/screens-final/`) | Prototype Route | Expo Router File (`steer/mobile/src/app/`) | Data Module (`src/api/`) | Bottom Tab |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `S75` | `S75-Web-saves-search.jpg` | `#/find` | `src/app/find/index.tsx` | `find.ts` (`searchWeb`, `readWebArticle`, `listWebDownloads`, `findDownloadableFiles`, `saveArticleToDocuments`) | `today` |
| `S64` | `S64-Look-ups.jpg` | `#/find/lookups` | `src/app/find/lookups.tsx` | `find.ts` (`lookupWeather`, `convertCurrency`, `lookupHolidays`, `lookupCountry`, `lookupWikipedia`, `searchBooks`, `searchPapers`, `verifyDoi`, `lookupProductStock`, `lookupSupportHours`) | `today` |
| `S67` | `S67-Time-tools.jpg` | `#/find/time` | `src/app/find/time.tsx` | `find.ts` (`timeNow`, `workingDaysBetween`, `addWorkingDays`, `convertTimezone`, `countdownTo`) | `today` |
| `S63` | `S63-All-tools-hub.jpg` | `#/tools` | `src/app/tools/index.tsx` | `find.ts` (`listTools`) | `today` |
| `S63-tool` | *(Direct tool runner)* | `#/tools/:name` | `src/app/tools/[name].tsx` | `find.ts` (`getTool`, `runTool`) | `today` |
| `P-STATES` | *(Honest system states)* | `#/states` | `src/app/states.tsx` | Shared kit states (`loading`, `empty`, `offline`, `error`, `permission`) | `today` |
