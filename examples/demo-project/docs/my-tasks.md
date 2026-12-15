# My tasks

Made-up tasks for the demo. Each open task becomes a bounty.

## Open

### 1. Choose the payment test account

- **State:** Ready
- **Kind:** decision · **Added:** 2026-12-03
- **Why:** The first test order waits for this choice.

**Steps**

1. Open the payment provider's test page.
2. Pick one of the two test accounts and write its name in the chat.

**Done when:** the chat names the test account.

### 2. Put the payment test key into the secret box

- **State:** Wait: task 1
- **Kind:** secret · **Added:** 2026-12-05
- **Why:** The checkout cannot call the provider without it.

**Steps**

1. Type /secrets in the chat and set the key.

**Done when:** the checkout test passes.

### 3. Click through the checkout once

- **State:** Ready to test
- **Kind:** test · **Added:** 2026-12-10

**Steps**

1. Open the shop, add a product, pay with the test card.

**Done when:** the order shows as paid.

## Done

### 0. Pick a shop name
- **State:** done
