# Owner guide

## First day
1. Open the invitation e-mail, choose a password (10 characters or more).
2. On the counter PC open the counter address, sign in with e-mail, password and the **Till ID** from MTK Meds.
3. **Setup** walks the till to **"Ready for offline billing"**. Choose a recovery passphrase and keep it in the pharmacy safe.
4. Load opening stock with the template in [`templates/import`](../../templates/import/README.md). The dry run must show 0 errors and 0 duplicates. You and the pharmacist sign the printout.
5. **Manage → Staff**: invite cashiers and pharmacists (plan limits apply). **Manage → Tills**: enrol a second counter if your plan allows.
6. Run two supervised days and reconcile them before staff work alone.

## Every day: your phone
**Owner** shows today's and yesterday's sales, money out on khata, and what needs you: stock exceptions, review queue, serious complaints, counts to approve, batches expiring in 30 days, bills not yet synced. It works on a phone browser (Professional and Chain plans).

## Receive a delivery
**Receive** → supplier, invoice number, purchase order if any, freight. Scan each product, then the batch, expiry, paid quantity and bonus quantity. Bonus stock lowers the unit cost; it is never counted as income. Short deliveries against a purchase order are flagged.

## Suppliers and credit
**Suppliers** → purchase orders, what you owe, and returns. Return expired or damaged stock, then track it until the credit note arrives (**Credit received**).

## Close the shift
**Close shift** → enter the opening float and the cash you counted. MTK Meds shows expected cash, the difference, and Raast QR payments still waiting to be checked. A large difference needs a written reason. Every adjustment is a new entry; nothing is edited or deleted.

## Khata
**Khata** lists customers who owe money, with their limit. **Receive payment** records a payment. Weekly reminders go by SMS if your SMS gateway is set up; otherwise mark the customer as reminded in person. Reminders show only your pharmacy name and the amount, never a medicine.

## Reports
**Reports → Gross profit** for any date range: sales, refunds, cost of goods sold (landed cost per batch), gross profit. Credit sales and unverified QR are not cash; expenses are not included. Have your accountant check it before relying on it.

## Branches (Chain plan)
**Transfers**: send stock to another branch (oldest expiry first), receive it there, and give a reason for any shortage. Branch stock requests are approved by head office, never by the branch that asked.

## Online storefront
**Online orders → Online ordering for this branch**: switch it on, set your location, radius and collection hours. Your pharmacy is listed only while its licence is verified and current and a till has checked in within 24 hours.

## Support access
If MTK Meds support asks to look at your shop, you approve it in **Manage → MTK Meds support access**, for a limited time. A banner shows on every till while it lasts, and support never sees customer records. You can end it any time.

## Your data
**Manage → Export all records** prepares a complete encrypted copy at any time, whatever your subscription state.
