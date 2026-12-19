# The AWS part

![How an alert travels](../docs/architecture.svg)

| Service | Why we use it |
|---|---|
| IoT Core | Each board has its own certificate. If Board B loses power, IoT Core sends its "last will", so the family knows |
| Step Functions | Waits 1 or 2 minutes for an answer, even if the phone is off, and shows every step in the console |
| Lambda | Small programs that only run when something happens |
| DynamoDB | Latest status, the history and the readings for the replay (both deleted after 30 days) and open questions |
| S3 Object Lock | A copy of every event that nobody can change or delete for 3 days (`EvidenceLockDays`; a real home would use 90) |
| Polly | Speaks the alert in Hindi in the Telegram message |
| Cognito | Only the family can see when the home is empty. Nobody can sign up by themselves |
| API Gateway | The app's door to AWS; every request needs a Cognito login |
| Amplify | Hosts the app |
| SSM Parameter Store | Keeps the Telegram token encrypted, never in the code |
| CloudWatch, Budgets | Logs, and a mail if the cost passes the limit |

Every event carries a fingerprint made from itself and the one before it. The Police Report checks the whole chain and the locked copies,
so a changed or removed event is noticed.

Board B sounds the buzzer by itself after NO or no reply, so the alarm also works without internet. AWS carries the question
and the answer. If Board B goes offline while a question is open, AWS treats that as suspicious and tells the neighbour.

## Set up

1. Sign in: `aws login` (opens the browser). The profile needs permission to create the services above.
2. `powershell -File cloud\deploy.ps1 -Email you@example.com` makes everything, a certificate for Board B, and the first family login.
3. `powershell -File cloud\telegram.ps1` asks for the bot token and connects Telegram.

Private files (certificate, keys) go to the private folder outside this repo, like the WiFi password.

The evidence bucket can only be deleted after its lock has ended. Deleting the stack leaves it behind on purpose.

Tests without AWS: `python -m unittest discover cloud/tests`
