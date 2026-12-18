# Notification

In-app and email notifications. A module raises a domain event, and this domain decides
who is told and how. The module itself doesn't need to know.

## Flow

```
domain event ──► NotificationSubscriber ──► Notifier ──► channels
                 (works out recipients,                  (in-app and email work;
                  builds the message)                     SMS and WhatsApp are stubs)
```

- **Messages carry no beneficiary personal data.** They hold only a link to the record
  (`related_type` and `related_id`).
- **In-app is always on.** `InAppChannel` stores the notification. Email is queued and
  sent over SMTP when the user's preferences allow it.
- **SMS and WhatsApp are stubs.** `isAvailable()` returns false and `send()` throws. To
  add one, write a real client and make `isAvailable()` return true.
- **Recipients are de-duplicated.**

## Events that notify

| Event | Who is told |
| --- | --- |
| A Service Request is raised | The owner MDA's approvers |
| A Service Request is accepted or declined | The requester |
| An ownership transfer is requested | The current owner's approvers |
| A referral changes status | Both MDAs' referral staff |
| A referral deadline is missed | Both MDAs and the next escalation level |
| A grievance is assigned | The assignee |
| A grievance is resolved | The handling MDA's grievance team and the person who logged it |
| A grievance deadline is missed | The handling MDA's team and the next escalation level |

To add one, create a domain event and add a handler to `NotificationSubscriber`.

The System Administrator's broadcast (`POST /notifications/broadcast`) goes through the
same `Notifier`.

## Links from a notification

`related_type` is the model's snake-case name, such as `referral`, `grievance` or
`service_request`. The web app's bell turns it into a link.

## Endpoints

Each user can see and change only their own notifications. These routes need no
particular permission.

- `GET /notifications` (filter `filter[status]=unread`) and
  `GET /notifications/unread-count`
- `POST /notifications/{id}/read` and `POST /notifications/read-all`
- `GET /notifications/preferences` and `PUT /notifications/preferences`
  (`email_enabled`)

Tests: `tests/Feature/Notification`.
