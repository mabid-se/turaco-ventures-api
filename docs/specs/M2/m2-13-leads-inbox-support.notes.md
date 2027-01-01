# M2-13 notes: leads inbox support

Background for `M2-13-leads-inbox-support.spec.md`. Not part of the spec. Owner Q&A on November 27th, 2026.

## Q1 Lead number serial

- Question: lead 58 of November is `TV 2611.58`. What is the first December lead? (A) restarts each month, `TV 2612.1`. (B) restarts each January, `TV 2612.59`. (C) never restarts.
- Recommended: A. Numbers stay short, and `YYMM` already keeps them unique.
- Owner: "1 a".
- Decision: A. The serial restarts at 1 each month.

## Q2 Is `no_response` open or finished?

- Question: M2-10 treats `no_response` as open. When a sales person leaves, their open leads go back to Unassigned, but their finished leads stay with them. The web inbox shows "No response" under Finished. (A) keep it open. (B) make it finished in the API too.
- Recommended: B, unless the team follows up on these customers later.
- Owner: "until person is not said yes or no, we won't mark it finished, until unless the sales person followed up 4 5 times."
- Decision: A. `no_response` stays open, so the API does not change. A lead is finished only when the customer says yes or no. Sales follows up 4 to 5 times before that.
- Follow-up for the web: move "No response" from Finished to Open in the inbox.
- Not built: the API does not count follow-ups or enforce the 4 to 5 attempts. It is a working practice, not a rule in code.

## Q3 Note kind

- Question: there are two kinds of lead notes. Staff type some, and the API writes others when the status or assignee changes ("Status changed from New to Quoted"). Both carry the person who saved as author, so the web cannot tell them apart. (A) the API labels each note `history` or `staff`. (B) the web guesses from the text. (C) later.
- Recommended: A. Guessing from the text breaks if the wording changes or a staff note starts with the same words.
- Owner: "keep them separate".
- Decision: A. Notes carry `kind` (AC-11). The migration labels existing notes by their fixed opening words: `Status changed from`, `Assigned to`, `Reassigned from`, `Unassigned from`.

## Q4 Sort by status

- Question: should clicking the Status column sort the leads? (A) no, the status filter covers it. (B) yes, in the order New, In discussion, Quoted, and so on.
- Recommended: A. It is cheap to add later if the web asks.
- Owner: "4. a".
- Decision: A. There is no status sort.

## Choices made in the spec without a question

- Multi-value style: repeated parameters (`?source=website&source=whatsapp`), plus one `…Mode` (`include` or `exclude`) per filter. Decision 35 says this slice sets the style for every staff list.
- Lead number counter: a counter row per month, raised in one statement inside the lead's create transaction. Two forms sent at once queue on that row, so they never share a serial.
- Staff options reuses the `leads:assign` permission (super admin and admin), so there is no new permission key.
