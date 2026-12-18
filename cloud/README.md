# The AWS part

```
Board B --MQTT over TLS--> IoT Core --rule--> DynamoDB   (latest status, every second)
                                    --rule--> Lambda     (events: movement, doorway alert, offline ...)
                                                 |
                                                 v
                       Step Functions: ask the family -> wait for YES/NO -> check -> tell the neighbour
                                   |                          ^
                              Telegram                 app or Telegram button
                                                              |
       phone app --Cognito login--> API Gateway --> Lambda ---+--> IoT Core --> Board B (YES, NO, mode)
```

| Service | Why we use it |
|---|---|
| IoT Core | Each board has its own certificate. If Board B loses power, IoT Core sends its "last will", so the family knows |
| Step Functions | Waits 1 or 2 minutes for an answer, even if the phone is off, and shows every step in the console |
| Lambda | Small programs that only run when something happens |
| DynamoDB | Latest status, the history (deleted after 30 days) and open questions |
| Cognito | Only the family can see when the home is empty. Nobody can sign up by themselves |
| API Gateway | The app's door to AWS; every request needs a Cognito login |
| Amplify | Hosts the app |
| SSM Parameter Store | Keeps the Telegram token encrypted, never in the code |
| CloudWatch, Budgets | Logs, and a mail if the cost passes the limit |

Board B sounds the buzzer by itself after NO or no reply, so the alarm also works without internet. AWS carries the question
and the answer. If Board B goes offline while a question is open, AWS treats that as suspicious and tells the neighbour.

## Set up

1. Sign in: `aws login` (opens the browser). The profile needs permission to create the services above.
2. `powershell -File cloud\deploy.ps1 -Email you@example.com` makes everything, a certificate for Board B, and the first family login.
3. `powershell -File cloud\telegram.ps1` asks for the bot token and connects Telegram.

Private files (certificate, keys) go to the private folder outside this repo, like the WiFi password.

Tests without AWS: `python -m unittest discover cloud/tests`
