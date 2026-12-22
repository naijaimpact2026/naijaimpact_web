# Audio and video calls (Stream Video)

Calls run on **Stream Video**, on the Stream app **"naija impact app"**. It uses its own API key, separate from the chat key. User ids are the same profile ids chat uses.

All endpoints authenticate the same way as the rest of the mobile API:

```
Authorization: Bearer <supabase access token>
```

## 1. Connect the video client

### `GET /api/calls/token`

Response:

```json
{
  "apiKey": "…",
  "token": "…",
  "userId": "<profile id>",
  "user": { "id": "…", "name": "…", "image": "…" }
}
```

What it does:
- It creates or updates the user in the video app.
- The token is valid for 24 hours. Pass a `tokenProvider` that calls this endpoint again when it needs a fresh one.
- It returns `503` when calls aren't configured. Hide the call buttons in that case.

React Native (`@stream-io/video-react-native-sdk`):

```ts
const { apiKey, user } = await api.get('/api/calls/token')
const client = StreamVideoClient.getOrCreateInstance({
  apiKey,
  user,
  tokenProvider: async () => (await api.get('/api/calls/token')).token,
})
```

Flutter uses the same idea with `stream_video_flutter`.

## 2. Start a call from a chat

### `POST /api/calls`

Body:

```json
{ "channelId": "<chat channel id>", "kind": "audio" | "video" }
```

Response:

```json
{ "callId": "…", "callType": "default", "kind": "audio" }
```

What the server does:
- It checks that you are a member of that chat and that the chat isn't blocked.
- It creates the call and rings every other member of the chat. This works for DMs and groups of up to 50.

Call settings:
- **Camera:** the call type defaults the camera on, so for audio calls the client must call `call.camera.disable()` before and after `join()`.
- **Size:** at most 8 people in a call.
- **Recording:** none.
- **Ringing:** rings for 30 seconds.

Then join as the caller:

```ts
const call = client.call(callType, callId)
await call.get()
if (kind === 'audio') await call.camera.disable()
await call.join()
if (kind === 'audio') await call.camera.disable()
```

**Caller side rules (same as web):**
- If no one joins within 30 seconds, call `call.endCall()`. This counts as a missed call.
- If everyone rejects (the `call.rejected` event), call `call.endCall()`.
- **Cancel** while ringing: call `call.endCall()`.
- **Call log message:** when the call ends, post one message in the chat:
  - **Text:**
    - `Voice call · 2:34` or `Video call · 2:34`
    - `Missed voice call` / `Missed video call`
    - `Declined voice call` / `Declined video call`
  - **Extra field:** `call_log: { kind, status: 'answered' | 'missed' | 'declined', duration_s, call_id }`

Error codes:

| Code | Meaning |
|---|---|
| `400` | Bad body, no one else in the chat, or group too big |
| `403` | The chat is blocked |
| `404` | Not a member of the chat |

## 3. Incoming calls

The SDK's ringing support delivers incoming calls: a call in `client.state.calls` with `call.ringing === true` and `!call.isCreatedByMe`.

| Action | Code |
|---|---|
| Accept | `call.join()` (camera off first if `call.state.custom.kind !== 'video'`) |
| Decline | `call.leave({ reject: true, reason: 'decline' })` |

`call.state.custom` holds:
- `channelId`
- `kind`: `'audio'` or `'video'`
- `isGroup`
- `channelName`

In a 1:1 call, when the other person leaves, leave too.

**Background ringing** (app closed or locked) needs push set up on the Stream Video app:
- iOS: an Apple VoIP certificate
- Android: Firebase

The certificates still need uploading in the Stream dashboard: App settings, then Push providers.

## 4. Join a group call already in progress

### `GET /api/calls/active?channelId=<chat channel id>`

Response:

```json
{
  "call": {
    "callId": "…",
    "callType": "default",
    "kind": "video",
    "participantCount": 2,
    "createdBy": { "id": "…", "name": "…" }
  }
}
```

or:

```json
{ "call": null }
```

Show a "Join" banner in the chat while `participantCount > 0`. To join, call `client.call(callType, callId).join()`.
