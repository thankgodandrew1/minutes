# Accessing the Minutes operator console

Open **https://minutes-g60b.onrender.com/operator**. This is a separate platform sign-in. Your regular Minutes password and session do not open it, and an operator sign-in does not open a Minutes workspace.

## First-time setup

1. Open `/operator` and select **First-time setup**.
2. Enter the email address that received a platform operator grant and its one-time setup code. The code expires after 24 hours. The first owner's code is in a private file on the office computer, outside this repository. GitHub does not contain the code.
3. Select **Start setup**. Add the displayed private key to an authenticator app. Keep that key private.
4. Create a **separate operator password** of at least 14 characters. Use a different password from your regular Minutes account.
5. Enter the current six-digit code from the authenticator and select **Complete operator setup**.

If you are away from the office computer, you will need secure access to that private setup file or a new code issued from a trusted administrative terminal. Do not put the setup code or authenticator key in GitHub, chat, email tickets, or screenshots.

## Signing in later

1. Open **https://minutes-g60b.onrender.com/operator** and select **Sign in**.
2. Enter your operator email, **operator password**, and a fresh six-digit authenticator code.
3. Select **Sign in to operator console**. The operator session lasts 20 minutes. Use **Sign out of operator console** when finished; it does not sign you out of the regular Minutes app.

If a code was just used, wait for the next code in your authenticator. Five failed attempts temporarily lock that operator account for 15 minutes. If your setup code expired, your authenticator is lost, or your operator password is forgotten, a platform owner or database-authorized administrator must reset your operator enrollment. The recovery procedure is in [OPERATOR_CONSOLE.md](OPERATOR_CONSOLE.md).

## What access includes

Operator roles control platform metadata, support cases, incidents, recovery checks and feature controls. They do not grant access to private workspace records, attachments, ballots or another person's account. Operators are granted by platform owners; owning a Minutes workspace does not automatically grant operator access.
