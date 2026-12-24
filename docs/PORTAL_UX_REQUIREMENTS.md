# Portal UI and UX requirements

Requirements for taking the Odisea portal (`frontend/portal`) from "consistent and working" to a product an agency would choose over a spreadsheet. Each requirement has an id so it can become a board issue. Nothing here is scheduled yet.

Status of this document: proposal, written 2026-12-09 from a review of the running portal. The user profiles in section 1 are assumptions, not research, and are the first thing to confirm.

## 1. Who we are designing for

| User | Where they work | What they do all day | What wins them |
|---|---|---|---|
| **Agent in a small Bulgarian agency** (2 to 10 people) | Desktop, one monitor, often with the customer on the phone or at the desk | Enters reservations made with many tour operators, records payments, answers "how much is left and by when" | Speed of entry, never retyping, an answer in under five seconds |
| **Agency owner or manager** (agency admin) | Desktop in the office, phone outside it | Checks what is owed this week, what is late, what commission is still to come; corrects mistakes | One trustworthy screen, figures that match the bank, a clear trail of who changed what |
| **Tour operator back office** | Desktop, long sessions | Oversees bookings, payments, agencies, catalog and pricing | Density, filters, bulk work, no surprises |

Assumptions behind these profiles:

- Today the agency keeps this in Excel, a paper folder and the operator's e-mails. The comparison in the user's head is Excel: instant, dense, forgiving.
- Users are not technical and many are over 40. Bulgarian is the only language they will read.
- The owner looks at money on the phone; the agent rarely enters data on the phone.
- Trust is the product: one wrong total and the agency goes back to the spreadsheet.

## 2. Design principles

1. **Answer first.** Every screen opens on the answer to its most common question (what is late, how much is left), not on a form or a filter.
2. **Faster than the spreadsheet.** A returning agent records a payment in three interactions and a new reservation in under a minute from a contract.
3. **Never lose typed work.** No error, expired session, conflict or navigation discards what the user entered.
4. **Money is exact and explained.** Every derived figure can be traced to its parts on the same screen.
5. **Calm by default, loud only when late.** Red is reserved for overdue money and destructive actions.
6. **One way to do each thing.** One name, one place and one pattern per action across the portal.
7. **The operator's brand, our discipline.** Brand colour and logo change per deployment; layout, status colours and behaviour do not.

## 3. What is already good (keep)

- A shared UI kit (`app/shared/ui`) and one token file; screens look like one product.
- Runtime branding with contrast-safe inks.
- Status chips carry a label, never colour alone; money is right-aligned in tabular figures.
- Problem codes map to Bulgarian messages; destructive and corrective actions ask for a reason.
- Loading skeletons, empty states, reduced-motion support, visible focus rings.

## 4. Problems found in the current portal

Observed on the running build on 2026-12-08.

| # | Problem | Where |
|---|---|---|
| P1 | Date fields show the browser's format (`09/15/2026`) while every other date is `15.09.2026 г.` | every form with `type="date"` (8 files) |
| P2 | Two navigation items are both called "Резервации", and "Нова резервация" (sidebar) and "Добави резервация" (ledger) create different things | agency sidebar |
| P3 | Amount fields are bare number inputs: no thousands separator, no currency, a dot or comma question the user has to guess | 10 files |
| P4 | A fully paid reservation still offers "Запиши плащане" as the primary action, and each past payment carries a red "Анулирай" button | ledger reservation detail |
| P5 | Editing on a stale version discards the user's edits | ledger reservation form |
| P6 | No way to find a reservation from anywhere: search exists only inside the list screen | whole portal |
| P7 | No export or print of the list, the dashboard or a reservation | ledger |
| P8 | Long forms have the save button only at the bottom; no unsaved-changes warning | reservation form, program content form |
| P9 | After a plan downgrade the ledger disappears from the portal although the API still allows reading | agency shell |
| P10 | No keyboard path for the frequent actions | whole portal |
| P11 | History and the dashboard load everything; they will slow down with real volumes | ledger |
| P12 | No skip link, and live regions exist in one place only | shell, forms |

## 5. Global requirements

### 5.1 Shell and navigation

- **G-1** Rename so no two destinations share a name. Proposed: platform area "Оферти и заявки" (Търсене, Програми, Заявки, Документи) and ledger area "Регистър" (Преглед, Резервации, Туроператори). Final wording is a product decision.
- **G-2** The sidebar's primary button follows the area the user is in and is labelled with what it creates ("Нова резервация в регистъра", "Ново търсене").
- **G-3** Global search in the shell, opened with `/` or `Ctrl+K`: finds ledger reservations by reference, holder or operator, platform bookings by number, and screens by name. Results are grouped and keyboard navigable.
- **G-4** Sidebar counts for what needs attention: overdue instalments on "Преглед", and nothing else. A count that is always present stops being read.
- **G-5** The sidebar collapses to icons on widths under 1200 px and becomes a drawer under 900 px; the collapsed state is remembered per user.
- **G-6** Breadcrumbs on every screen deeper than one level, and the browser title names the record ("BH-2026-771 · Регистър").
- **G-7** A plan the agency does not have shows the area as locked with one sentence on what it offers, not hidden. After a downgrade the ledger stays readable and says that writing is off.

### 5.2 Feedback and safety

- **G-8** Every successful write confirms with a toast that names what happened ("Записано плащане 450,00 € по BH-2026-771") and, where the API allows it, offers "Отмени" for ten seconds.
- **G-9** Errors appear next to the field that caused them and in a summary at the top of the form that links to each field. The summary is announced to screen readers.
- **G-10** Leaving a form with unsaved changes asks once. A session that expires during editing re-authenticates and keeps the form.
- **G-11** A version conflict shows what changed on the server next to what the user typed and lets them keep their values. It never resets the form.
- **G-12** Destructive and corrective actions use a dialog that states the consequence in one sentence and names the record; the confirm button repeats the verb ("Анулирай плащането").
- **G-13** Disabled controls say why on hover and on focus.
- **G-14** No screen is ever blank: loading shows a skeleton of the real layout, failure shows the message and a retry, empty shows what to do next.

### 5.3 Forms and input

- **G-15** One date field component for the whole portal: typed entry as `дд.мм.гггг`, calendar popover with Monday first and Bulgarian month names, shortcuts ("днес", "+7 дни"), and the weekday shown after a date is chosen. Replaces every native date input.
- **G-16** One money field component: right-aligned, tabular figures, the reservation's currency inside the field, accepts comma or dot, formats on blur as `1 500,00`, never changes the value while the user types.
- **G-17** Selects with more than seven options are searchable; the tour operator picker creates a new operator inline without leaving the form.
- **G-18** Long forms keep the save bar fixed at the bottom of the viewport with the number of errors and the main totals; `Ctrl+S` saves.
- **G-19** Tab order follows the reading order, `Enter` in a single-line field moves to the next field in data-entry forms, and the first field is focused when a form or sheet opens.
- **G-20** Optional fields are marked "(по избор)"; required ones are not starred. Help text is one line and sits under the field.

### 5.4 Tables and lists

- **G-21** One table component: sticky header, sortable columns with a visible sort state, row click opens the record, a keyboard-reachable row menu for secondary actions.
- **G-22** Filters sit above the table as chips that show their value; the whole filter state lives in the URL so a view can be bookmarked and shared.
- **G-23** Saved views per user ("Просрочени", "Падеж тази седмица", "Чакаме комисиона").
- **G-24** Two densities, comfortable and compact; compact is the default for the operator area.
- **G-25** Server-side paging everywhere, with the total count and the range shown.
- **G-26** Export of the current filtered view to CSV and Excel, and a print stylesheet for lists and record pages.
- **G-27** On phones a table becomes a list of cards with the two figures that matter and the status; no horizontal scrolling.

### 5.5 Language, dates and money

- **G-28** Bulgarian everywhere, including validation, empty states, file dialogs' surrounding text and e-mails. Formal "Вие" is not used; imperatives are neutral ("Запишете", "Изберете").
- **G-29** Dates: `15.09.2026 г.` in text and tables; deadlines show absolute and relative together ("20.12.2026 г. · след 11 дни"). Overdue shows how long ("преди 18 дни").
- **G-30** Money: `1 500,00 €`, non-breaking space as thousands separator, the currency always present, totals never mixed across currencies.
- **G-31** A glossary of the fixed terms (титуляр, доплащане, падеж, анулиране, сторниране) is kept next to the dictionary and the same word is used for the same thing on every screen.

### 5.6 Accessibility

- **G-32** WCAG 2.2 AA: contrast 4.5:1 for text and 3:1 for controls and focus rings with any operator brand colour, checked at runtime as today.
- **G-33** Everything works with the keyboard alone; a skip link jumps to the content; focus is trapped in dialogs and sheets and returns to the opener.
- **G-34** Targets are at least 40 by 40 px on desktop and 44 by 44 px on touch.
- **G-35** Text scales to 200 % without loss; layouts hold at 320 px width.
- **G-36** Status changes, toasts and form errors are announced through live regions.

### 5.7 Performance

- **G-37** Navigation between screens shows content within 300 ms on a warm session, using the skeleton until then.
- **G-38** Initial bundle under 500 kB compressed transfer; every feature area stays lazy.
- **G-39** Lists with more than 100 rows page on the server; no screen loads an unbounded collection.

## 6. Page requirements

### 6.1 Sign in

- **L-1** Operator logo and name from branding, one column, e-mail and password, show-password toggle, caps-lock notice.
- **L-2** The same message for unknown e-mail and wrong password; a lockout says when to try again.
- **L-3** "Забравена парола" exists or the screen says whom to contact. (No reset flow exists in the API today.)

### 6.2 Ledger overview

- **O-1** Opens on "what needs me today": overdue and due in seven days, each with count and amount per currency, each a link to the filtered list.
- **O-2** The action list groups by urgency (overdue, this week, later), shows operator, holder, instalment, amount, due date with relative time, and has "Запиши плащане" on the row.
- **O-3** A 30-day strip of upcoming payments by day, so the owner sees the week's cash need at a glance.
- **O-4** Commission: expected, received and outstanding per currency, with a link to the reservations still waiting.
- **O-5** A first-run state for an empty ledger: three steps (add an operator, add a reservation or import a contract, record a payment) with the import offered first when available.
- **O-6** Cancelled reservations that still carry a balance are listed separately with what to do about them.

### 6.3 Ledger reservations list

- **R-1** Default view is open reservations sorted by the nearest due date; overdue rows are marked at the row start, not only in a column.
- **R-2** Columns: reference, operator, holder, travel dates, price, paid, remaining, next due, status. Paid and remaining are also shown as a thin progress bar.
- **R-3** Filters as chips: status, operator, travel period, due within, overdue only, free text. Saved views per G-23.
- **R-4** Row actions: record a payment, open documents, edit.
- **R-5** A totals row for the filtered set, per currency.
- **R-6** Export and print per G-26.

### 6.4 New and edit reservation

- **F-1** The form starts with the choice "От договор" or "На ръка". With a contract, the upload area accepts drag and drop, shows the file and the reading progress, and can be cancelled.
- **F-2** After a reading, the document is shown beside the form on wide screens so the user checks values against the source. Each filled field is marked as read from the document; fields the reader was unsure of are highlighted with the reason, and the mark clears when the user confirms or edits the field.
- **F-3** A summary at the top states how many fields were filled and how many need review, with "next field to review" navigation.
- **F-4** Sections in the order the contract is read: operator and reference, traveller and dates, amounts, schedule, commission, notes.
- **F-5** The schedule editor offers presets ("30 % депозит, остатък 20 дни преди пътуване"), shows the running difference between schedule and price, and sorts by due date.
- **F-6** Commission shows the calculated amount live and says what it is calculated from.
- **F-7** A duplicate reference for the same operator is detected while typing, with a link to the existing reservation.
- **F-8** The save bar per G-18 offers "Запиши" and "Запиши и добави нова"; conflicts per G-11; unsaved-changes guard per G-10.
- **F-9** When money has already moved, locked fields say why and who can change them; a change that needs a reason asks for it in place.

### 6.5 Ledger reservation detail

- **D-1** The header shows reference, operator, holder, travel dates and status; the summary shows price, paid, remaining and next due, with remaining as the largest figure only while something remains. A fully paid reservation says "Платена изцяло" instead.
- **D-2** The primary action depends on the state: "Запиши плащане" while money is owed, "Отбележи получена комисиона" when paid and commission is outstanding, "Приключи" when both are settled.
- **D-3** Schedule and payments are read as one story: each instalment shows which payments covered it.
- **D-4** Recording a payment is a sheet pre-filled with the next open instalment's amount and today's date; the amount can be set to "остатъка" in one click; a proof document can be attached in the same step.
- **D-5** Voiding a payment and other corrections live in a row menu, not as red buttons on every row.
- **D-6** Documents: drag and drop, type chosen after the drop, inline preview for PDF and images, download, and delete for admins.
- **D-7** History reads as sentences ("Мария промени цената от 2 000,00 € на 1 900,00 € · причина: отстъпка от оператора"), is paged, and can be filtered to money changes.
- **D-8** A printable one-page statement of the reservation for the agency's own file.

### 6.6 Tour operators

- **T-1** A list with name, contacts, number of open reservations and amount owed per currency; a click opens the operator's reservations.
- **T-2** Create and edit in a sheet; archive asks for confirmation and says existing reservations are kept.
- **T-3** Archived operators are hidden behind a filter, not deleted from view.

### 6.7 Offers: search, programs, booking wizard, bookings

- **B-1** Search keeps the last criteria, shows results as comparable cards with total price per party, what is included, and the payment deadline; compare stays available for up to three offers.
- **B-2** The wizard shows progress, saves the draft at every step, lets the user return to any earlier step without losing later ones, and shows the price summary at all times.
- **B-3** Passenger entry supports paste from a list, copies the surname to family members, and validates document dates against the travel dates.
- **B-4** Booking detail leads with the next required action and its deadline, then the timeline.
- **B-5** A booking made on the platform can be added to the ledger in one action, pre-filled. (Needs a product decision; the two are separate today.)

### 6.8 Operator back office

- **A-1** "Днес" leads with what needs a decision (holds expiring, payments to confirm, failed supplier calls), each with its own action.
- **A-2** Lists use the compact density, saved views, bulk selection and export.
- **A-3** Settings screens (branding, company, documents, pricing) show a live preview of the effect before saving.
- **A-4** The still-missing screens (pricing simulator, external reservations, inquiry forms, e-mail outbox) are built on the same components when they are scheduled.

## 7. Styling requirements

### 7.1 Foundations

- **S-1** Keep the current base: Inter, 14 px body, a light neutral stage, radii 20 / 14 / 10, one elevation for surfaces and one for overlays.
- **S-2** Reduce the glass effect to the shell and overlays; data surfaces (tables, forms) are solid white for contrast and print.
- **S-3** A type scale of six steps only (12, 13, 14, 16, 20, 28) and three weights (400, 500, 650). Page titles 28, card titles 16, table text 14, captions 12.
- **S-4** A spacing scale on a 4 px base (4, 8, 12, 16, 24, 32, 48), added to the tokens and used instead of one-off values.
- **S-5** Figures use tabular lining numerals everywhere, including KPI tiles and inputs. References and codes use the same face as text in medium weight, not a monospace font.

### 7.2 Colour

- **S-6** The brand colour is used for the primary action, the active navigation item, links and focus. It is never used for status.
- **S-7** Status colours are fixed across operators: green settled, amber due soon, red overdue or destructive, blue informational, grey draft or cancelled.
- **S-8** At most one red element group per screen region; overdue amounts are red text, not red backgrounds, except the chip.
- **S-9** A dark theme is not part of this work. Tokens are organised so one can be added later without touching components.

### 7.3 Components

- **S-10** One primary button per view. Secondary actions are outlined, tertiary are text, destructive are outlined red and filled red only inside the confirming dialog.
- **S-11** Chips: icon and label, 24 px high, never colour alone.
- **S-12** KPI tiles: label, one large figure, one line of context, and the whole tile is the link.
- **S-13** Sheets for creating and quick edits (payment, operator, schedule); full pages for the reservation form; dialogs only for confirmation.
- **S-14** Empty states: one line of what this is, one action, no illustration clutter.
- **S-15** Icons from one set at 16 and 20 px, always with a text label except in the collapsed sidebar and row menus, where they have tooltips and accessible names.

### 7.4 Motion

- **S-16** Motion explains a change of state and lasts 120 to 200 ms; nothing animates on page load; all of it is disabled under `prefers-reduced-motion`.

### 7.5 White label

- **S-17** An operator supplies logo, name, primary and accent colour. Everything else is fixed. A second-brand check (the orange proof) is part of the acceptance of every new component.
- **S-18** The login screen and e-mails carry the operator's brand; a discreet "Odisea" credit placement is a product decision.

## 8. Quality bar

A screen is done when:

1. The task-time targets hold on seeded data: record a payment in three interactions; create a reservation from a contract in under 60 seconds; find any reservation in under five seconds.
2. It works with the keyboard alone and passes an automated accessibility check with no serious findings.
3. It holds at 320, 768, 1280 and 1920 px, and with the second brand.
4. Loading, empty, error, no-permission and plan-locked states are each designed and reachable.
5. Five people from real agencies complete the core tasks without help. (Not yet arranged.)

## 9. Suggested order

| Step | What | Why first |
|---|---|---|
| 1 | P1 to P5: date and money fields, naming, state-aware actions, conflict handling (G-1, G-2, G-11, G-15, G-16, D-1, D-2, D-5) | Trust and daily friction; small and contained |
| 2 | Contract import experience (F-1 to F-3) | The feature that sells the ledger |
| 3 | Table component, filters in the URL, saved views, export (G-21 to G-26, R-1 to R-6) | Replaces the spreadsheet for the owner |
| 4 | Global search and keyboard paths (G-3, G-18, G-19) | Speed for the daily user |
| 5 | Overview redesign (O-1 to O-6) and detail story (D-3, D-7, D-8) | The owner's screen |
| 6 | Accessibility pass and phone layouts (G-32 to G-36, G-27) | Before the first paying agencies |
| 7 | Offers area and back office (section 6.7, 6.8) | Larger, less urgent |

## 10. Open questions

1. Are the user profiles in section 1 right, and can we watch three agencies do their current routine before building step 3 onward?
2. Final Bulgarian names for the two areas and their items (G-1).
3. Should a platform booking flow into the ledger (B-5)?
4. Is a password reset flow in scope (L-3)? It needs API work.
5. Does undo (G-8) justify API support, or is confirm-before-write enough for payments?
6. Which API additions are accepted: paging for history and the dashboard, operator totals (T-1), duplicate-reference lookup (F-7), export endpoints or client-side export.
7. Is Excel export required, or is CSV enough for the first agencies?
