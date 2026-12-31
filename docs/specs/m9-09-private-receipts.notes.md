# M9-09 Private expense receipts: notes

## The questions as asked

Answered December 31st, 2026: "keep suggestions - approved", so A for each.

Q1 Ali in accounts opens a fuel receipt. How does the photo reach the browser?
A: a link that works for 5 minutes, as for the signed stamp today. Anyone Ali sends it to can open it in those 5 minutes.
B: the photo passes through our API each time, so a copied address never works for others. Slower, and more work for our small server.
Recommended: A.

Q2 After an old receipt is copied to the private bucket and checked, what happens to the public copy?
A: it is removed, so the old address stops working. The photo itself is kept, in the private bucket.
B: it stays, and anyone with the old address can still open it. Recommended: A; with B the old receipts are not really private.
