# M9-03 Google Contacts: notes

Drafted December 31st, 2026. Decided before this spec (owner, December 27th, 2026): `shared: milestones/M9-owner-requests.md`, M9-03.

## What Google's documents say

Read December 31st, 2026: <https://developers.google.com/people/api/rest/v1/people/searchContacts>, `people/createContact`,
`people/updateContact` and `people.connections/list`.

- **Search** matches only the start of a field, and needs an empty "warm-up" search first. A contact saved as `0300 1234567` may
  therefore not be found by `+923001234567`.
- **Changes** for one account should be sent one after another, not at the same time.
- **An update** replaces every field it names, and is refused if the contact changed since it was read.

## Reasons

- **Find by reading the contact list, not by search.** The app reads the account's contacts in pages and compares numbers in one form. It is slower
  than a search, but finds numbers typed in any way. It happens only when staff press the button on a phone with no remembered match.
- **A number without a country code** is read as Pakistani.
- **Update sends the old emails and phones back with the new one.** Otherwise Google would remove them, because it replaces the whole field (Q2 A).
- **If the contact changed between reading and updating,** the app reads it again and tries once more.
- **Reserve the phone first.** The unique phone row stops a second press before Google is asked. A reservation left by a crash runs out after a
  minute, so it cannot block that phone.
- **If Google saved the contact but its answer was lost,** the next press reads the list and finds it, so it is not added again.
- **Plain web calls, no Google package**, the same way `src/notifications/gmail-client.ts` sends email.
- **Its own Google project and keys** (`GOOGLE_CONTACTS_*`), apart from sign-in and email, so a problem with one does not stop the others.
- **Its own route, not part of the lead's response.** A slow Google never slows the lead page.
- **`off` instead of an error** lets the code go live before the owner has done the setup.

## For the web slice

- The privacy policy must say that a customer's name, phone and email may be saved in the company's Google Contacts.
- If a customer asks for their data to be deleted, the contact must be deleted in Google by hand.

## The questions as asked

Answered December 31st, 2026. Q1: "should be synced", taken as A. Q2 to Q4: "keep suggestions", so A.

Q1 Someone corrects a name in Google itself. What does the card on the lead page show?
A: the new name, because the card asks Google each time (it appears a moment after the page). B: the old name, from a copy in the app, until someone presses a button.
Recommended: A. It is always right, and the app keeps no second copy of personal details.

Q2 The lead says "Ayesha Khan, ayesha@new.com"; Google says "Ayesha, ayesha@old.com". What does "Update contact" do?
A: the name is replaced; the new email is added and the old one stays. B: both are replaced, and the old email is gone. Recommended: A. Phone numbers work the same way.

Q3 What is saved in a new contact?
A: name, phone and email. B: also the city and the lead number (`TV 2611.58`) as a note. Recommended: A, less personal data in Google; the lead has the rest.

Q4 Who can press "Add" and "Update contact"?
A: everyone who can edit the lead: super admin, admin, and sales for their own leads. B: only super admin and admin; sales just see the card.
Recommended: A, because sales are the ones who call the customer.
