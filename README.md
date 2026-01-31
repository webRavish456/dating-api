## Dating Application Backend

### 1. Signup & Login (OTP-based Unified Auth)

`POST {{base_url}}/api/auth/user`

1. **Request OTP**
   - Body: `{ "number": "9876543210" }`
   - Sends a 5‑minute OTP via Twilio. Response indicates `isNewUser` and the next step.
2. **Verify OTP**
   - Body: `{ "number": "9876543210", "otp": "123456" }`
   - New users are created with `status: "Incomplete"` and receive:
     - `token` (JWT, expires in 30 days)
     - `nextStep: "update-profile"`
   - Returning users get their profile payload + fresh JWT (`nextStep: "home-feed"`).
3. **Logout**
   - `POST {{base_url}}/api/auth/user/logout`
   - Requires `Authorization: Bearer <JWT>`; token is placed in the blacklist.

> Always include `Authorization: Bearer <JWT>` for authenticated routes. Middleware `verifyToken` + `checkUserStatus` ensures the user is logged in and Active.

---

### 2. Update Profile & Account Activation3. Match & Chat Monitoring 
 - View match connections 
 - Monitor flagged chats 
 - Delete offensive conversations 

`POST {{base_url}}/api/user/update-profile`

- **Headers**
  - `Authorization: Bearer <JWT>`
  - `Content-Type: multipart/form-data`
- **Form-data fields**
  - Text: `name`, `dob`, `gender`, `interestedIn[]`, `lookingFor[]`, `job`, `education`, `hobby[]`, `currentRelationship`, `distancePreference`, `address[city]`, etc.
  - Files:
    - `profileImage` (single image)
    - `pictures` (multiple images; up to 10)
- **Validation highlights**
  - DOB must yield age between 18 and 100.
  - `gender` must be `male`, `female`, or `other`.
  - Only image MIME types accepted; Cloudinary rejects empty buffers.
- **Partial updates**
  - Send only the keys you want to change; JSON-only updates may use `{ "field": "name", "value": "Aeon" }`.
- **Response**
  - Returns the updated user object with Cloudinary URLs for media.

#### When does the account become Active?

The backend flips `status` from `"Incomplete"` to `"Active"` once all fields below are set:

- `name` (≥2 characters)
- `dob` (age between 18 and 100)
- `gender` (`male`, `female`, or `other`)
- `interestedIn` (non-empty array with `male`, `female`, or `everyone`)

Until then, restricted features (likes/swipes/chat) stay blocked.

- **Account deletion**

- **Headers**
  - `Authorization: Bearer <JWT>`
`Method: DELETE {{base_url}}/api/user/delete-account`
- Calling this endpoint now **deactivates** the account immediately and schedules permanent deletion in 21 days.
- Response includes `scheduledDeletionAt`; during this window the account stays inactive (login blocked by middleware).
- Contact support before the deadline if you need to reactivate; otherwise the daily cleanup job removes the account automatically.
- **Debug (dev only)** – if `ENABLE_DEBUG_DELETE=true`, hit `DELETE /api/user/debug/delete-account` to instantly remove the authenticated account (skips the 21-day grace period). Do **not** enable this in production.



---

### 3. Like & Swipe Routes (including Undo)

`POST {{base_url}}/api/swipe` and related endpoints (all require JWT + user status check)

| Endpoint | Purpose |
|----------|---------|
| `POST /swipe` | Perform `like` or `pass` swipe; mutual likes create a `Match`. |
| `POST /unswipe` | Remove a specific swipe (needs `swipedOnId`). |
| `POST /swipe/undo-last` | Undo the most recent swipe (like or pass). |
| `GET /home-feed` | Fetch swipe deck filtered by blocks/matches. |
| `GET /swipe/matches` | List active matches. |
| `POST /swipe/unmatch` | Break an existing match. |
| `GET /swipe/check-match` | Check if you and another user are matched. |
| `GET /swipe/likes` / `GET /swipe/history` | Inspect pending likes or swipe history. |
| `POST /swipe/accept-pending-like` | Convert a pending like (swipe or direct) into a match. |

#### Request bodies for like/swipe APIs

- **Swipe** – `POST /api/swipe`
  ```json
  {
    "swiperId": "64f6a1c3e9b5d1a2c3d4e5f6",
    "swipedOnId": "64f6a1c3e9b5d1a2c3d4e5f7",
    "direction": "like"
  }
  ```
  > `direction` must be `"like"` or `"pass"`. `swiperId` has to match the logged-in user. There is a special fallback where the backend accepts `{ "swipedOnId": "...", "direction": "like" }` if you're accepting a pending like sent to you—use this only when responding to someone else's like from the pending list. When a match is created (mutual like), a conversation is automatically created and the response includes `conversationId` along with the match data.

- **See pending swipes** - `GET user/swipe/likes`
  > It will fetch pending swipes list

- **Unswipe** – `POST /api/unswipe`
  ```json
  {
    "swipedOnId": "64f6a1c3e9b5d1a2c3d4e5f7"
  }
  ```
  > Deletes your swipe towards that user (whether like or pass) if it wasn’t already matched.

- **Undo last swipe** – `POST /api/swipe/undo-last`
  > No body required. The API looks up your most recent swipe and removes it unless a match already exists.

- **Accept pending like** – `POST /api/swipe/accept-pending-like`
  ```json
  {
    "targetUserId": "64f6a1c3e9b5d1a2c3d4e5f7"
  }
  ```
  > Use when someone liked you first (swipe or direct like). The backend confirms a pending like exists and immediately creates a match. A conversation is automatically created and `conversationId` is returned in the response.

- **Unmatch** – `POST /api/swipe/unmatch`
  ```json
  {
    "matchedUserId": "64f6a1c3e9b5d1a2c3d4e5f7"
  }
  ```
  > Turns the `Match` inactive so chat/likes are blocked going forward.

- **Pending likes** – `GET /api/swipe/likes`
  > No body. The response groups swipe likes and direct likes waiting for your response (super likes are flagged).

- **Swipe history** – `GET /api/swipe/history?direction=like`
  > Optional `direction` query (omit for all). Returns who you’ve swiped on with timestamps.

- **Matches** – `GET /api/swipe/matches`
  > No body. Lists all active matches (blocked users filtered out). Each match includes `conversationId` so you can immediately navigate to chat. If a conversation doesn't exist for an older match, it will be automatically created.

- **Check match** – `GET /api/swipe/check-match?userId=<otherUserId>`
  > No body. Verifies whether you’re matched with the provided user.

- **Like (direct likes / super likes)** – `POST /api/like`
  ```json
  {
    "likedTo": "64f6a1c3e9b5d1a2c3d4e5f7",
    "likedBy": "64f6a1c3e9b5d1a2c3d4e5f6",
    "like": 1,
    "superLike": 0
  }
  ```
  > At least one of `like` or `superLike` must be > 0. The backend deducts from the sender's remaining likes, creates the like record, and auto-matches if the other user already liked back. When a match is created, a conversation is automatically created and `conversationId` is returned in the response.

#### Undo Last Swipe via Postman

1. Authenticate to get a JWT.  
2. `POST {{base_url}}/api/swipe/undo-last` with `Authorization: Bearer <JWT>` and empty `{}` body.  
3. Responses:
   - `200 OK`: Returns `direction` and `restoredUser`.
   - `404 Not Found`: No swipes to undo.

`POST {{base_url}}/api/like`

- Body: `{ "likedTo": "<userId>", "likedBy": "<selfId>", "like": 1, "superLike": 0 }`
- Handles like counts, validates remaining likes, and creates matches when both sides like each other. Returns `matchId` and `conversationId` when a match is created.

---

### 4. Chat Routes

All chat endpoints live under `/api/user` and require:
- Valid JWT (`Authorization: Bearer <token>`)
- User status `Active`
- Both users must be matched (auto-checked in controllers)

> **Auto conversation creation:** whenever a match is created (via swipe, accept pending like, or direct like), the backend creates the conversation instantly and returns `conversationId`. `GET /api/user/swipe/matches` also includes `conversationId`, so the UI can jump straight to chat.

#### REST APIs (blocking guarantees)
| Method | Endpoint | Purpose |
|--------|----------|---------|
| `GET` | `/api/user/conversations` | All active conversations for the logged-in user (even if no messages yet). |
| `GET` | `/api/user/messages/:conversationId` | Paginated history (`?userId=<self>&page=1&limit=50`). Returns empty array when thread is new. |
| `POST` | `/api/user/message` | Send a message (conversation already exists from the match). Body needs `receiverId`, `content`, optional `messageType`. Sender is derived from the authenticated JWT (do not send `senderId` in the body). |
| `PUT` | `/api/user/read` | Mark all incoming messages in a conversation as read. Body: `{ conversationId }`. Uses authenticated user. Returns `messageIds` updated. |
| `PUT` | `/api/user/delivered` | Mark messages as delivered. Body: `{ messageIds: [...] }`. Uses authenticated user (recipient). |
| `GET` | `/api/user/check-eligibility` | Quick check whether two users can chat (matched + not blocked). |

---

#### Delivery & Read receipts

Delivery and read receipts are available via both REST and socket events so clients can display accurate message statuses (sent → delivered → read).

REST Endpoints

- `PUT /api/user/delivered` — Mark message(s) as delivered
  - Headers: `Authorization: Bearer <JWT>`
  - Body: `{ "messageIds": ["<messageId1>", "<messageId2>"] }`
  - Response (200):
    ```json
    { "status": true, "message": "Messages marked as delivered", "messageIds": ["<messageId1>"] }
    ```
  - Notes: Only the **recipient** of a message may mark it delivered. Caller is authenticated via JWT.

- `PUT /api/user/read` — Mark all incoming messages in a conversation as read
  - Headers: `Authorization: Bearer <JWT>`
  - Body: `{ "conversationId": "<conversationId>" }`
  - Response (200):
    ```json
    { "status": true, "message": "Messages marked as read", "messageIds": ["<msg1>", "<msg2>"] }
    ```
  - Notes: Caller must be a participant in the conversation.

Socket Events (real-time) — useful for instant UI updates

- Server → Client
  - `newMessage` — emitted when a message is saved
    - payload: `{ conversationId, message, sender, timestamp }`
  - `messageDelivered` — emitted when one or more messages are delivered
    - payload: `{ conversationId, messageIds, deliveredBy, deliveredAt }`
  - `messageRead` — emitted when messages are marked as read
    - payload: `{ conversationId, messageIds, userId, readAt }`
  - `userTyping` — emitted when a participant is typing
    - payload: `{ userId, isTyping }`

- Client → Server
  - `messageDeliveredAck` — client acknowledges a single message delivered (server will emit `messageDelivered` on success)
    - payload: `{ messageId }`
  - `messageReadAck` — client acknowledges a single message read (server will emit `messageRead` on success)
    - payload: `{ messageId }`
  - `typing` — send typing state
    - payload: `{ conversationId, isTyping }`

Behavior notes

- If the recipient is currently connected, the server **auto-marks** the message as delivered and emits `messageDelivered` immediately.
- Use `messageDeliveredAck` and `messageReadAck` to explicitly confirm delivery/read from the client when appropriate (e.g., when messages are shown on screen).
- All delivery/read actions require authentication; server enforces that only recipients can mark deliveries and only conversation participants can mark reads.

Client examples — Flutter & JavaScript

Below are short, copy-ready snippets showing how to update the UI for "Delivered" (optional) and Instagram-like "Seen" behavior using `messageRead` and `messageDelivered` events.

Flutter (Socket.IO integration — presence, typing, instant-send)

This section explains how to integrate the backend Socket.IO events with a Flutter client using `socket_io_client`. It covers:
- Presence (`userOnline` / `userOffline`) and `lastSeen` handling
- Typing indicators (debounced client emits + server auto-clear after 5s)
- Instant-send fast-path: show temporary message immediately, then replace with enriched `newMessageUpdate`
- Handling delivery/read receipts and save failures

```dart
import 'package:socket_io_client/socket_io_client.dart' as IO;
import 'package:uuid/uuid.dart'; // for local temp ids

class SocketService {
  IO.Socket? socket;
  final _uuid = Uuid();

  void init(String token) {
    socket = IO.io('https://your-api.com', {
      'transports': ['websocket'],
      'query': {'token': token},
      'autoConnect': true,
    });

    socket!.on('connect', (_) => print('socket connected: ${socket!.id}'));

    // Presence
    socket!.on('userOnline', (data) {
      final userId = data['userId'];
      // update provider state: setOnline(userId, true)
    });
    socket!.on('userOffline', (data) {
      final userId = data['userId'];
      final lastSeen = data['lastSeen']; // server may include this
      // update provider state: setOnline(userId, false) and store lastSeen
    });

    // Typing updates (server auto-clears after ~5s)
    socket!.on('userTyping', (data) {
      final userId = data['userId'];
      final isTyping = data['isTyping'] as bool;
      // update UI to show or hide typing indicator for this user/conversation
    });

    // Fast-path incoming message — minimal payload for instant display
    socket!.on('newMessage', (data) {
      // data.message will be minimal (temp or saved) — show immediately
      final message = data['message'];
      // add to messages list; if tempId, replace later
    });

    // Enriched update after server saved/populated the message
    socket!.on('newMessageUpdate', (data) {
      final message = data['message'];
      // replace message in state using _id (or tempId mapping), update sender info
    });

    // Delivery & Read receipts
    socket!.on('messageDelivered', (data) {
      final messageIds = List<String>.from(data['messageIds'] ?? []);
      // mark those messages as delivered in state
    });
    socket!.on('messageRead', (data) {
      final lastReadId = data['lastReadMessageId'] ?? data['messageIds']?.last;
      final userId = data['userId'];
      // mark up-to-lastReadId as read for that conversation
    });

    // Save failure for optimistic messages
    socket!.on('messageSaveFailed', (data) {
      final tempId = data['tempId'];
      final reason = data['reason'];
      // show failure state and offer resend
    });
  }

  void sendTyping(String conversationId, bool isTyping) {
    // Debounce client calls (e.g., send at most once every 2s when typing)
    socket?.emit('typing', { 'conversationId': conversationId, 'isTyping': isTyping });
  }

  Future<void> sendMessageInstant(String conversationId, String receiverId, String content, { String messageType = 'text' }) async {
    // Create temp id and instant local message
    final tempId = _uuid.v4();
    final now = DateTime.now().toUtc();

    final tempMessage = {
      '_id': tempId,
      'conversation': conversationId,
      'sender': 'ME', // replace with actual user id in UI
      'content': content,
      'messageType': messageType,
      'createdAt': now.toIso8601String(),
      'delivered': false,
      'isRead': false,
      'isTemp': true
    };

    // Show immediately in UI (optimistic)
    // messagesProvider.addMessage(tempMessage);

    // Send via socket to take the fast-path
    socket?.emit('sendMessage', {
      'conversationId': conversationId,
      'receiverId': receiverId,
      'content': content,
      'messageType': messageType,
      'tempId': tempId // optional: helps server include on failure
    });

    // Server will emit 'newMessage' immediately (minimal payload)
    // and later send 'newMessageUpdate' with a fully saved message (replace by _id)
  }

  void dispose() {
    socket?.disconnect();
    socket?.destroy();
  }
}
```

Notes & best practices for Flutter clients

- Presence:
  - Listen to `userOnline` / `userOffline` and update your UI (green dot or last-seen text). The server currently broadcasts to relevant rooms (matches/conversation participants); expect a `lastSeen` in `userOffline` payload.
  - Keep an in-memory provider with userId → isOnline/lastSeen to render lists efficiently.

- Typing:
  - Use a short debounce (200–800 ms) on the client before sending `typing: true` to avoid flooding the socket.
  - Send `typing: false` when you send a message or after a short idle timeout. The server also auto-clears typing after ~5s of inactivity.

- Instant-send (fast-path):
  - Show the message immediately with a local `tempId` and optimistic state.
  - Replace/merge the temp message when `newMessageUpdate` arrives (use `_id` to reconcile). If you receive `messageSaveFailed` with `tempId`, show an error UI and allow retry.
  - Use `volatile` emits on the server — if the network drops, messages may be retried client-side.

- Receipts:
  - When a recipient receives messages and shows them on screen, call `PUT /api/user/read` with `conversationId` and `lastReadMessageId` to persist read receipts. The server will emit `messageRead` to other participants.
  - Use `messageDeliveredAck` to explicitly acknowledge delivery for a message if you want the server to mark it as delivered (server auto-marks when online).

- Reconnection & state sync:
  - On reconnect, refetch recent messages from the REST API (`GET /api/user/messages/:conversationId`) and `GET /api/user/conversations` for `lastRead`/presence snapshot.
  - Reconcile any locally unsent or temp messages (resend if necessary).

Example provider snippet (simplified)

```dart
class PresenceProvider extends ChangeNotifier {
  final Map<String, bool> _online = {};
  final Map<String, DateTime?> _lastSeen = {};

  bool isOnline(String userId) => _online[userId] ?? false;
  DateTime? lastSeen(String userId) => _lastSeen[userId];

  void setOnline(String userId, bool online, { DateTime? lastSeenAt }) {
    _online[userId] = online;
    if (!online && lastSeenAt != null) _lastSeen[userId] = lastSeenAt;
    notifyListeners();
  }
}
```

This should be a complete, copy-ready Flutter guide for presence, typing, instant messages, receipts, and reconnection handling. If you want, I can also add a short React/JS snippet for the instant-send pattern, or a Postman collection demonstrating `PUT /api/user/read` and delivery endpoints.


JavaScript / React (socket)

```js
import io from 'socket.io-client';
const socket = io(API_BASE, { query: { token: JWT } });

socket.on('messageRead', (data) => {
  const { conversationId, lastReadMessageId, userId } = data;
  if (userId === otherUserId) {
    setMessages(prev => prev.map(m => {
      // compare using createdAt timestamp or ObjectId timestamp
      if (m._id === lastReadMessageId || new Date(m.createdAt) <= new Date(messages.find(x=>x._id===lastReadMessageId).createdAt)) {
        return { ...m, isRead: true };
      }
      return m;
    }));
  }
});

// When opening the conversation, call REST to mark seen up to last message shown
await fetch(`${API_BASE}/api/user/read`, {
  method: 'PUT',
  headers: { 'Authorization': `Bearer ${JWT}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({ conversationId: convId, lastReadMessageId: lastVisibleMessageId })
});
```

Notes & best practices

- Use `lastReadMessageId` (or its `createdAt` timestamp) for comparisons — it's more efficient than updating many per-message flags.
- On reconnection, sync state by re-fetching the last messages and the conversation `lastRead` info from `GET /api/user/conversations` or `GET /api/user/messages/:conversationId`.
- UI: show a single "Seen" indicator under the last message that the other user has read (e.g., display their small profile image or "Seen" text).

---

**GET /api/user/conversations**
- Headers: `Authorization: Bearer <JWT>`
- Response (200):
```json
{
  "status": true,
  "conversations": [
    {
      "_id": "65abc123def4567890abcd12",
      "participants": [
        { "_id": "USER1_ID", "name": "User 1", "profileImage": "..." },
        { "_id": "USER2_ID", "name": "User 2", "profileImage": "..." }
      ],
      "lastMessage": {
        "_id": "65def456ghi789012jkl345",
        "content": "Hey! Free this weekend?",
        "messageType": "text"
      },
      "lastMessageTime": "2024-01-15T10:35:00.000Z",
      "isActive": true,
      "createdAt": "2024-01-15T10:30:00.000Z",
      "updatedAt": "2024-01-15T10:35:00.000Z",
      "lastRead": { "userId": "USER2_ID", "lastMessageId": "65def456ghi789012jkl345", "readAt": "2024-01-15T10:36:10.000Z" }
    }
  ]
}
```

**GET /api/user/messages/:conversationId**
- Headers: `Authorization: Bearer <JWT>`
- Query: `?page=1&limit=50`
- Response (200):
```json
{
  "status": true,
  "messages": [
    {
      "_id": "65def456ghi789012jkl345",
      "conversation": "65abc123def4567890abcd12",
      "sender": {
        "_id": "USER1_ID",
        "name": "User 1",
        "profileImage": "..."
      },
      "content": "Hey! Free this weekend?",
      "messageType": "text",
      "isRead": false,
      "createdAt": "2024-01-15T10:35:00.000Z",
      "updatedAt": "2024-01-15T10:35:00.000Z"
    }
  ]
}
```

**POST /api/user/message**
- Headers: `Authorization: Bearer <JWT>`, `Content-Type: application/json`
- Body:
```json
{
  "senderId": "64f6a1c3e9b5d1a2c3d4e5f6",
  "receiverId": "64f6a1c3e9b5d1a2c3d4e5f7",
  "content": "Hey! Free this weekend?",
  "messageType": "text"
}
```
- Response (201):
```json
{
  "status": true,
  "message": {
    "_id": "65def456ghi789012jkl345",
    "conversation": "65abc123def4567890abcd12",
    "sender": {
      "_id": "64f6a1c3e9b5d1a2c3d4e5f6",
      "name": "User 1",
      "profileImage": "...",
      "pictures": []
    },
    "content": "Hey! Free this weekend?",
    "messageType": "text",
    "isRead": false,
    "createdAt": "2024-01-15T10:35:00.000Z",
    "updatedAt": "2024-01-15T10:35:00.000Z"
  }
}
```
*`senderId` must match the authenticated user; only supported message types (text/image/video) are accepted.*

**PUT /api/user/read**
- Headers: `Authorization: Bearer <JWT>`, `Content-Type: application/json`
- Body:
```json
{
  "conversationId": "65abc123def4567890abcd12",
  "userId": "64f6a1c3e9b5d1a2c3d4e5f6"
}
```
- Response (200):
```json
{
  "status": true,
  "message": "Messages marked as read"
}
```

**GET /api/user/check-eligibility**
- Headers: `Authorization: Bearer <JWT>`
- Query: `userId=<selfId>&otherUserId=<target>`
- Response (200):
```json
{
  "status": true,
  "canChat": true,
  "message": "You can chat with this user"
}
```

#### Realtime (Socket.IO)
Use the same base URL with `?token=<JWT>` when establishing the socket connection.
1. `io("http://localhost:8000", { query: { token: "<JWT>" } })`
2. Optionally `socket.emit("joinConversation", "<conversationId>")` for scoped events
3. Send realtime message:
   ```js
   socket.emit("sendMessage", {
     conversationId: "<conversationId>",
     receiverId: "<otherUserId>",
     content: "Hey!",
     messageType: "text"
   });
   ```
4. Listen for updates:
   ```js
   socket.on("newMessage", ({ conversationId, message, sender, timestamp }) => { ... });
   socket.on("userTyping", ({ userId, isTyping }) => { ... });
   ```
5. Typing indicator: `socket.emit("typing", { conversationId, isTyping: true })`
6. Disconnect when done: `socket.disconnect()`

Socket events are best-effort realtime notifications; even if the socket misses an event, the REST APIs remain the source of truth.

---

### 5. Plans & Subscription Management

`/api/user` plan endpoints (JWT required)

| Endpoint | Description |
|----------|-------------|
| `GET /showPlans` | List active plans (free/premium/gold). |
| `GET /plan/:planId` | Detailed info for a specific plan. |
| `GET /current-plan` | Shows user’s active plan + subscription metadata. |
| `GET /premium-status` | Returns effective user entitlements and limits (`features`, `limits`, `remainingLikes`). Requires `Authorization: Bearer <JWT>`. |
| `GET /plan-history` | Purchase history. |
| `POST /purchase-plan` | Buy a plan (`planId`, `paymentId`, `planType`). |
| `POST /upgrade-plan` | Upgrade/downgrade current plan. |
| `POST /cancel-subscription` | Cancel auto-renew; plan downgrades after expiry. |
| `POST /activate-free-plan` | Switch back to the free tier if no active paid plan. |

---

### 7. Admin Panel Features

The API includes comprehensive admin panel functionality for monitoring user interactions and managing support requests.

#### Match & Chat Monitoring

**Endpoints for monitoring user matches and moderating chats:**

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/admin/matches` | Get all match connections with filtering options |
| `GET` | `/api/admin/matches/:id` | Get specific match details |
| `DELETE` | `/api/admin/matches/:id` | Delete a match connection |
| `GET` | `/api/admin/flagged-chats` | Get all flagged/reported chats |
| `GET` | `/api/admin/flagged-chats/:id` | Get flagged chat details |
| `PUT` | `/api/admin/flagged-chats/:id/status` | Update flagged chat status |
| `DELETE` | `/api/admin/flagged-chats/:id/conversation` | Delete offensive conversation |
| `GET` | `/api/admin/matches/analytics` | Get match analytics |
| `GET` | `/api/admin/chats/analytics` | Get chat moderation analytics |

**Example Requests:**

- **Get Matches** - `GET /api/admin/matches?page=1&limit=10&status=active`
  - Headers: `Authorization: Bearer <admin_jwt>`
  - Response includes match details, user profiles, and timestamps

- **Get Flagged Chats** - `GET /api/admin/flagged-chats?page=1&limit=10&status=pending&severity=high`
  - Returns reported conversations with reporter details and severity levels

- **Update Flagged Chat Status** - `PUT /api/admin/flagged-chats/:id/status`
  ```json
  {
    "status": "resolved",
    "adminNotes": "Conversation reviewed and appropriate action taken"
  }
  ```

- **Delete Offensive Conversation** - `DELETE /api/admin/flagged-chats/:id/conversation`
  - Permanently removes the conversation and logs the action

#### Admin Module 1: User Management

**Endpoints for comprehensive user management and moderation:**

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/admin/users` | Get all users with basic info and pagination |
| `GET` | `/api/admin/users/search` | Advanced search and filter users |
| `GET` | `/api/admin/users/:userId/details` | Get detailed user profile information |
| `GET` | `/api/admin/users/:userId/matches` | View user's match connections |
| `GET` | `/api/admin/users/:userId/activity` | Get user activity logs and statistics |
| `PATCH` | `/api/admin/users/:userId/approve` | Approve, reject, suspend, or activate user profiles |
| `POST` | `/api/admin/users/bulk-action` | Bulk approve/reject multiple profiles |
| `POST` | `/api/admin/users/:userId/ban` | Ban user (temporary or permanent) |
| `DELETE` | `/api/admin/users/:userId/ban` | Unban user |
| `GET` | `/api/admin/users/banned` | Get list of all banned users |
| `PATCH` | `/api/admin/users/:userId/status` | Update user status |
| `DELETE` | `/api/admin/users/:userId` | Permanently delete user |

**Example Requests:**

- **Get All Users** - `GET /api/admin/users?page=1&limit=20`
  - Returns paginated list of all users with basic information

- **Advanced User Search** - `GET /api/admin/users/search?search=john&gender=male&status=Active&plan=premium&ageMin=25&ageMax=35&city=Delhi`
  - Advanced filtering with multiple criteria and pagination

- **Get User Details** - `GET /api/admin/users/:userId/details`
  - Returns comprehensive user profile including statistics and history

- **Approve/Reject Profile** - `PATCH /api/admin/users/:userId/approve`
  ```json
  {
    "action": "approve",
    "reason": "Profile meets all requirements"
  }
  ```

- **Bulk Profile Actions** - `POST /api/admin/users/bulk-action`
  ```json
  {
    "userIds": ["user1", "user2", "user3"],
    "action": "suspend",
    "reason": "Bulk suspension for policy violations"
  }
  ```

- **Ban User** - `POST /api/admin/users/:userId/ban`
  ```json
  {
    "banType": "temporary",
    "banDuration": 30,
    "reason": "Violation of community guidelines"
  }
  ```

- **Delete User** - `DELETE /api/admin/users/:userId`
  - Permanently removes user and all associated data

### User Status Flow
1. **Active**: User account is fully functional
2. **Suspended**: User temporarily blocked (can be reactivated)
3. **Rejected**: Profile rejected during approval process
4. **Banned**: User permanently removed from platform

### Moderation Actions
- **Approve**: Activate user account and profile
- **Reject**: Deny profile approval with reason
- **Suspend**: Temporarily disable account
- **Activate**: Restore suspended account
- **Ban**: Permanent removal from platform
- **Delete**: Complete data removal

### Search & Filter Options
- **Text Search**: Name, email, mobile number
- **Demographics**: Gender, age range, location (city/state/country)
- **Account Status**: Active, Suspended, Rejected, Banned
- **Subscription**: Free, Premium, Gold, Platinum
- **Activity**: Registration date, last login, engagement metrics

#### User Management Flow: Step-by-Step Guide

**How admins manage users and maintain platform quality:**

---

**Step 1: Admin accesses user management dashboard**
- Logs into admin panel and navigates to "User Management" section
- Views comprehensive user overview with key metrics:
  - Total users, active users, new registrations
  - User distribution by plan, gender, location
  - Recent activity and engagement statistics

*API Call:*
```
GET /api/admin/users?page=1&limit=50
```

**Step 2: Admin searches and filters users**
- Uses advanced search to find specific users or user groups
- Applies multiple filters simultaneously:
  - Search by name, email, or phone
  - Filter by status, plan, location, age range
  - Sort by registration date, activity level, or engagement

*API Call:*
```
GET /api/admin/users/search?search=john&status=Active&plan=premium&city=Delhi&ageMin=25&ageMax=35
```

**Step 3: Admin reviews user profiles**
- Clicks on user to view detailed profile information
- Examines user data including:
  - Basic information (name, age, location, photos)
  - Account details (registration date, plan, status)
  - Activity statistics (matches, likes, messages)
  - Profile completion and verification status

*API Call:*
```
GET /api/admin/users/{userId}/details
```

**Step 4: Admin checks user activity and matches**
- Reviews user's interaction history and engagement
- Examines match connections and conversation patterns
- Identifies potential issues or violations
- Assesses user behavior and community compliance

*API Calls:*
```
GET /api/admin/users/{userId}/activity
GET /api/admin/users/{userId}/matches
```

**Step 5: Admin takes moderation actions**
- Based on review, decides on appropriate action:
  - **Approve**: New profiles meeting requirements
  - **Reject**: Profiles not meeting standards
  - **Suspend**: Temporary blocks for violations
  - **Activate**: Restore suspended accounts
  - **Ban**: Permanent removal for severe violations

*API Call:*
```
PATCH /api/admin/users/{userId}/approve
Body: {
  "action": "suspend",
  "reason": "Inappropriate profile content"
}
```

**Step 6: Admin handles bulk operations**
- For large-scale issues (spam accounts, policy violations)
- Selects multiple users for batch actions
- Applies consistent moderation across user groups
- Maintains efficiency for high-volume tasks

*API Call:*
```
POST /api/admin/users/bulk-action
Body: {
  "userIds": ["user1", "user2", "user3"],
  "action": "suspend",
  "reason": "Bulk action for spam behavior"
}
```

**Step 7: Admin manages banned users**
- Monitors banned user list with expiry tracking
- Handles temporary ban expirations automatically
- Reviews permanent bans and deletion requests
- Maintains ban reason documentation

*API Calls:*
```
GET /api/admin/users/banned
DELETE /api/admin/users/{userId}/ban  // Unban user
```

---

**Step 8: Admin performs account deletions**
- For severe violations or user requests
- Complete data removal with audit trail
- Ensures compliance with data retention policies
- Logs deletion reasons and authorization

*API Call:*
```
DELETE /api/admin/users/{userId}
```

---

**Admin responsibilities:**
- Fair and consistent profile approval standards
- Evidence-based moderation decisions
- Protection of user privacy and data
- Documentation of all actions and reasons
- Regular review of suspended/banned accounts
- Compliance with platform policies and legal requirements

---

## User Management Workflow

### Profile Approval Process

**Step 1: New User Registration**
- User creates account and completes profile
- Profile automatically set to "pending" status
- User receives confirmation and next steps

**Step 2: Admin Review Queue**
- New profiles appear in admin approval queue
- Admin reviews profile completeness and compliance
- Checks for appropriate content and information accuracy

*API Call:*
```
GET /api/admin/users?status=pending&page=1&limit=20
```

**Step 3: Approval Decision**
- Admin approves or rejects based on guidelines:
  - **Approve**: Complete, appropriate profile → Status: "Active"
  - **Reject**: Incomplete or inappropriate → Status: "Rejected"
- User receives notification with decision and reasoning

*API Call:*
```
PATCH /api/admin/users/{userId}/approve
Body: {
  "action": "approve",
  "reason": "Profile meets all requirements"
}
```

**Step 4: Post-Approval Monitoring**
- Approved users can fully use the platform
- Admin monitors for ongoing compliance
- Handles reports and violations as they occur

---

### Account Moderation Process

**Step 1: Issue Identification**
- Reports, complaints, or admin discovery
- User behavior violates community guidelines
- Account shows suspicious activity patterns

**Step 2: Investigation**
- Admin reviews user profile and activity
- Examines evidence and violation history
- Determines severity and appropriate response

**Step 3: Action Implementation**
- Applies appropriate moderation level:
  - **Warning**: First offense, minor violation
  - **Suspension**: Temporary block (1-30 days)
  - **Ban**: Permanent removal from platform
- Documents action with detailed reasoning

**Step 4: User Notification**
- User receives clear notification of action
- Includes reason and appeal process information
- Option to contact support for clarification

---

### Bulk Management Operations

**Step 1: Identifying Patterns**
- Admin detects coordinated violations
- Spam accounts, fake profiles, or organized abuse
- Large-scale policy violations

**Step 2: Selection Criteria**
- Defines criteria for affected user group
- Uses search filters to identify all relevant accounts
- Reviews selection for accuracy before action

**Step 3: Batch Execution**
- Applies consistent action to all selected users
- Maintains detailed audit trail for each account
- Provides summary of bulk operation results

*API Call:*
```
POST /api/admin/users/bulk-action
Body: {
  "userIds": ["user1", "user2", "user3", "user4", "user5"],
  "action": "suspend",
  "reason": "Bulk suspension for spam network"
}
```

---

### User Lifecycle Management

**1. Registration Phase**
- User creates account → Status: `pending`
- Profile completion and initial verification

**2. Approval Phase**
- Admin review → Status: `Active` or `Rejected`
- User gains full platform access

**3. Active Usage Phase**
- User engages with platform → Status: `Active`
- Ongoing monitoring and support

**4. Moderation Phase (if needed)**
- Violation occurs → Status: `Suspended` or `Banned`
- Investigation and appropriate action

**5. Resolution Phase**
- Issue resolved → Status: `Active` (restored)
- Or account permanently removed

---

### Status Flow Diagram

```
pending (new registration)
    ↓ [Admin review]
Active (approved) ↔ Suspended (temporary block)
    ↓ [Severe violation]
Rejected (denied)      Banned (permanent removal)
```

---

### Response Time Guidelines

- **Profile Approvals**: Review within 24 hours
- **Urgent Moderation**: Response within 4 hours
- **Standard Moderation**: Response within 24 hours
- **Bulk Operations**: Processed within 1 hour
- **Ban Appeals**: Review within 48 hours

### Key Features

- Advanced search and filtering capabilities
- Comprehensive user profile views
- Bulk operations for efficiency
- Automated ban expiry tracking
- Complete audit trail for compliance
- Real-time user statistics and analytics
- Integration with reporting system
- Automated moderation workflows
- Appeal process for disputed actions

#### Admin Module 2: Reported Users & Moderation

**Endpoints for managing reported users and moderation actions:**

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/admin/reports` | Get all reported users with filtering options |
| `GET` | `/api/admin/reports/:id` | Get specific report details |
| `PUT` | `/api/admin/reports/:id/status` | Update report status and take moderation action |
| `PUT` | `/api/admin/reports/bulk-update` | Bulk update multiple reports |
| `GET` | `/api/admin/reports/analytics` | Get reporting analytics |
| `GET` | `/api/admin/users/:id/profile` | View detailed user profile for moderation |
| `POST` | `/api/user/report-user` | User reports another user |
| `GET` | `/api/user/my-reports` | User views their submitted reports |

**Example Requests:**

- **Get All Reports** - `GET /api/admin/reports?page=1&limit=10&status=pending&severity=high`
  - Returns reports with reporter/reported user details, reasons, and timestamps

- **Get Report Details** - `GET /api/admin/reports/:id`
  - Returns complete report information including user profiles and action history

- **Update Report Status** - `PUT /api/admin/reports/:id/status`
  ```json
  {
    "actionTaken": "warned",
    "adminNotes": "User warned for inappropriate behavior",
    "banDuration": 7
  }
  ```

- **Bulk Update Reports** - `PUT /api/admin/reports/bulk-update`
  ```json
  {
    "reportIds": ["report1", "report2"],
    "updates": {
      "actionTaken": "temporary_ban",
      "banDuration": 30,
      "adminNotes": "Bulk action for spam reports"
    }
  }
  ```

- **View User Profile** - `GET /api/admin/users/:id/profile`
  - Returns detailed user information for moderation decisions

- **User Report Submission** - `POST /api/user/report-user`
  ```json
  {
    "reportedUserId": "user_id_to_report",
    "reason": "inappropriate_behavior",
    "description": "User sent inappropriate messages and photos",
    "evidence": ["screenshot1.jpg", "chat_log.txt"]
  }
  ```

### Report Status Flow
1. **Pending**: New report submitted, awaiting review
2. **Under Review**: Admin is investigating the report
3. **Action Taken**: Moderation action applied (warned/banned)
4. **Resolved**: Report handled and closed
5. **Dismissed**: Report found to be invalid

### Moderation Actions
- **Warned**: User receives warning notification
- **Temporary Ban**: User suspended for specified duration
- **Permanent Ban**: User permanently removed from platform

### Report Reasons
- Inappropriate Behavior
- Harassment
- Spam
- Fake Profile
- Underage Content
- Hate Speech
- Other

#### User Reporting Flow: Step-by-Step Guide

**How users report problematic behavior in the dating app:**

---

**Step 1: User encounters problematic behavior**
- Receives inappropriate messages, photos, or encounters fake profiles
- Experiences harassment or spam from another user
- Decides to report the user for violating community guidelines

**Step 2: User accesses reporting feature**
- Opens user profile they want to report
- Looks for "Report User" or "Flag Profile" option
- Or finds report button in chat conversations

**Step 3: User selects report reason**
- Chooses from predefined categories:
  - "Inappropriate Behavior" - Sending explicit content
  - "Harassment" - Threatening or abusive messages
  - "Spam" - Unsolicited promotional content
  - "Fake Profile" - Suspected bot or fake account
  - "Underage Content" - Content suggesting minor involvement
  - "Hate Speech" - Discriminatory or offensive language
  - "Other" - Custom reason

*What the user sees:*
```
Report Reason: Harassment
Description: This user has been sending threatening messages and won't stop despite being asked to.
Evidence: [Attach screenshots of messages]
[Attach chat history]
```

**Step 4: User provides details and evidence**
- Writes detailed description of the incident
- Attaches screenshots, chat logs, or other evidence
- Explains why this violates community guidelines
- Submits the report

*API Call:*
```
POST /api/user/report-user
Body: {
  "reportedUserId": "64f6a1c3e9b5d1a2c3d4e5f7",
  "reason": "harassment",
  "description": "User sent threatening messages and won't stop contacting me",
  "evidence": ["threat_messages.jpg", "chat_history.pdf"]
}
```

---

**Step 5: User gets confirmation**
- Receives confirmation: "Report submitted successfully"
- Gets report reference number for tracking
- Option to block the reported user immediately

**Step 6: User tracks their report**
- Goes to "My Reports" or "Report History" section
- Views status of submitted reports
- Can see if action has been taken

*API Call:*
```
GET /api/user/my-reports
Response: [
  {
    "id": "report_123",
    "reportedUser": "User Name",
    "reason": "harassment",
    "status": "under_review",
    "submittedAt": "2024-01-15T10:00:00.000Z"
  }
]
```

**Step 7: User receives updates**
- Gets notification when admin reviews the report
- Receives updates on moderation actions taken
- Can appeal if they disagree with the outcome

**Step 8: User sees results**
- Reported user gets warned, suspended, or banned
- User feels safer knowing inappropriate behavior is addressed
- Can continue using the app with improved safety

---

**What users can expect:**
- Reports reviewed within 24 hours
- Anonymous reporting (reporter identity protected)
- Evidence-based moderation decisions
- Clear communication about actions taken
- Option to appeal moderation decisions
- Immediate blocking capability while report is processed

---

#### Admin Moderation Flow: Step-by-Step Guide

**How admins manage reported users and maintain community safety:**

---

**Step 1: Admin accesses reports dashboard**
- Logs into admin panel and navigates to "Reports" section
- Views all pending reports with filtering options:
  - Status: pending, under_review, action_taken, resolved, dismissed
  - Severity: low, medium, high, critical
  - Reason: harassment, spam, inappropriate_behavior, etc.
  - Date range and search by user

*API Call:*
```
GET /api/admin/reports?page=1&limit=20&status=pending&severity=high
```

**Step 2: Admin reviews report details**
- Clicks on specific report to view full details
- Reviews reporter's description and attached evidence
- Examines reported user's profile and history
- Checks for patterns of behavior

*API Calls:*
```
GET /api/admin/reports/{report_id}
GET /api/admin/users/{reported_user_id}/profile
```

**Step 3: Admin investigates the user**
- Reviews user's account creation date and activity
- Checks previous reports or violations
- Examines chat logs and interaction history
- Verifies evidence provided in the report

**Step 4: Admin determines appropriate action**
- Based on severity and evidence, decides on action:
  - **Warning**: First offense, clear violation but not severe
  - **Temporary Ban**: Repeated behavior or moderate severity (1-30 days)
  - **Permanent Ban**: Severe violations or multiple offenses
  - **Dismiss**: Insufficient evidence or misunderstanding

*API Call:*
```
PUT /api/admin/reports/{report_id}/status
Body: {
  "actionTaken": "temporary_ban",
  "banDuration": 7,
  "adminNotes": "User sent explicit content after multiple warnings",
  "severity": "high"
}
```

**Step 5: Admin applies the moderation action**
- System automatically applies the chosen action
- User receives notification about the moderation decision
- Action is logged in audit trail for compliance

**Step 6: Admin handles bulk reports**
- For spam reports or coordinated abuse, uses bulk actions
- Selects multiple reports with similar violations
- Applies consistent moderation across all cases

*API Call:*
```
PUT /api/admin/reports/bulk-update
Body: {
  "reportIds": ["report1", "report2", "report3"],
  "updates": {
    "actionTaken": "warned",
    "adminNotes": "Bulk warning for spam behavior"
  }
}
```

---

**Step 7: Admin monitors effectiveness**
- Tracks repeat offenders and violation patterns
- Reviews analytics to identify trending issues
- Adjusts moderation policies based on data

**Step 8: Admin handles appeals**
- Users can appeal moderation decisions
- Admin reviews appeal with additional context
- May reverse or modify the original decision

---

**Admin responsibilities:**
- Fair and evidence-based decision making
- Consistent application of community guidelines
- Protection of user privacy and safety
- Documentation of all moderation actions
- Response to reports within 24 hours for high-priority cases

---

## Reported Users & Moderation Workflow

### User Journey: Reporting Problematic Behavior

**Step 1: Encountering Issues**
- User experiences harassment, inappropriate content, or suspicious behavior
- Decides to report the offending user to maintain community safety

**Step 2: Accessing Report Feature**
- Opens the problematic user's profile or chat
- Finds and clicks the "Report" or "Flag" button
- Selects appropriate report category and provides details

*API Call:*
```
POST /api/user/report-user
Body: {
  "reportedUserId": "target_user_id",
  "reason": "harassment",
  "description": "Detailed description of the incident",
  "evidence": ["evidence_files"]
}
```

**Step 3: Confirmation and Tracking**
- Receives confirmation that report was submitted
- Can track report status through their account
- Option to block the reported user immediately

*API Call:*
```
GET /api/user/my-reports
```

**Step 4: Receiving Updates**
- Gets notifications about report progress
- Learns about moderation actions taken
- Feels confident that issues are being addressed

---

### Admin Workflow: Managing Reports

**Step 1: Reviewing Reports**
- Admin dashboard shows all pending reports
- Filters by priority, type, and status
- Reviews report details and evidence

*API Call:*
```
GET /api/admin/reports?status=pending&severity=high
```

**Step 2: Investigating Users**
- Examines reported user's profile and history
- Checks for previous violations or patterns
- Reviews attached evidence thoroughly

*API Call:*
```
GET /api/admin/users/{user_id}/profile
```

**Step 3: Taking Action**
- Determines appropriate moderation based on severity
- Applies warning, suspension, or ban as needed
- Documents reasoning for audit trail

*API Call:*
```
PUT /api/admin/reports/{report_id}/status
Body: {
  "actionTaken": "temporary_ban",
  "banDuration": 30,
  "adminNotes": "Violation of community guidelines"
}
```

**Step 4: Bulk Operations**
- Handles multiple similar reports efficiently
- Maintains consistency in moderation decisions

*API Call:*
```
PUT /api/admin/reports/bulk-update
Body: {
  "reportIds": ["id1", "id2"],
  "updates": { "actionTaken": "warned" }
}
```

---

### Report Lifecycle Phases

**1. Submission Phase**
- User submits report → Status: `pending`
- Report gets queued for admin review

**2. Review Phase**
- Admin reviews evidence → Status: `under_review`
- Investigates user history and patterns

**3. Decision Phase**
- Admin determines action → Status: `action_taken`
- Applies warning, ban, or dismissal

**4. Resolution Phase**
- Action executed → Status: `resolved`
- Users notified of outcome

**5. Appeal Phase (Optional)**
- User can appeal → Status: `under_appeal`
- Admin re-reviews with additional context

**6. Final Phase**
- Appeal resolved or auto-closed → Status: `closed`

---

### Status Flow Diagram

```
pending (report submitted)
    ↓ [Admin reviews]
under_review (investigating)
    ↓ [Decision made]
action_taken (warning/ban applied)
    ↓ [Action completed]
resolved (case closed)
    ↓ [Optional appeal]
under_appeal (user appeals)
    ↓ [Appeal reviewed]
closed (final resolution)
```

---

### Moderation Guidelines

- **Warning**: First offense, minor violations
- **Temporary Ban**: 1-30 days for moderate violations
- **Permanent Ban**: Severe or repeated violations
- **Dismissal**: Insufficient evidence or false reports

### Response Time SLAs

- **Critical Reports**: Review within 4 hours
- **High Priority**: Review within 24 hours
- **Medium Priority**: Review within 48 hours
- **Low Priority**: Review within 72 hours

### Key Features

- Anonymous reporting to protect users
- Evidence-based moderation decisions
- Comprehensive audit trail for compliance
- Bulk operations for efficiency
- Appeal system for fairness
- Real-time notifications for all parties
- Analytics and reporting for trend analysis
- Integration with user blocking system

#### Admin Module 3: Match & Chat Monitoring

**Endpoints for monitoring user matches and moderating conversations:**

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/admin/matches` | Get all match connections with filtering options |
| `GET` | `/api/admin/matches/analytics` | Get match analytics and statistics |
| `GET` | `/api/admin/chats/flagged` | Get all flagged/reported chats |
| `GET` | `/api/admin/chats/flagged/analytics` | Get flagged chat analytics |
| `PATCH` | `/api/admin/chats/flagged/:reportId` | Update flagged chat status |
| `GET` | `/api/admin/conversations/:conversationId` | Get conversation details with messages |
| `DELETE` | `/api/admin/conversations/:conversationId` | Delete offensive conversation |

**Example Requests:**

- **Get Match Connections** - `GET /api/admin/matches?page=1&limit=10&status=active&matchType=mutual&startDate=2024-01-01&endDate=2024-12-31&search=john`
  - Returns match connections with user details, conversation status, and activity

- **Get Match Analytics** - `GET /api/admin/matches/analytics?period=30d`
  - Returns match statistics, conversation rates, and engagement metrics

- **Get Flagged Chats** - `GET /api/admin/chats/flagged?page=1&limit=10&status=pending&severity=high&reason=harassment`
  - Returns reported conversations with severity levels and reporter details

- **Update Flagged Chat Status** - `PATCH /api/admin/chats/flagged/:reportId`
  ```json
  {
    "status": "resolved",
    "adminNotes": "Conversation reviewed and appropriate action taken",
    "actionTaken": "warning_sent"
  }
  ```

- **Get Conversation Details** - `GET /api/admin/conversations/:conversationId`
  - Returns complete conversation with all messages and participant details

- **Delete Offensive Conversation** - `DELETE /api/admin/conversations/:conversationId`
  ```json
  {
    "reason": "harassment",
    "adminNotes": "Conversation contained threatening messages"
  }
  ```

### Match Status Types
- **Active**: Currently active match connections
- **Inactive**: Matches that are no longer active
- **Mutual**: Both users have liked each other
- **Premium**: Matches created through premium features

### Flagged Chat Status Flow
1. **Pending**: New report submitted, awaiting review
2. **Investigating**: Admin is reviewing the conversation
3. **Resolved**: Issue has been addressed
4. **Dismissed**: Report found to be invalid

### Severity Levels
- **Low**: Minor inappropriate content
- **Medium**: Moderate violations
- **High**: Serious violations requiring immediate action
- **Critical**: Severe violations (hate speech, threats, etc.)

### Report Reasons
- Harassment
- Spam
- Inappropriate Content
- Threats
- Hate Speech
- Other

#### Match & Chat Monitoring Flow: Step-by-Step Guide

**How admins monitor user interactions and maintain conversation safety:**

---

**Step 1: Admin accesses monitoring dashboard**
- Logs into admin panel and navigates to "Match & Chat Monitoring" section
- Views overview of match activity and flagged content statistics
- Monitors real-time alerts for new reports and high-severity issues

*API Call:*
```
GET /api/admin/matches/analytics?period=7d
```

**Step 2: Admin reviews match connections**
- Examines active match connections and user engagement patterns
- Identifies unusual activity (mass matching, suspicious patterns)
- Monitors conversation initiation and response rates
- Filters by date range, match type, and user search terms

*API Call:*
```
GET /api/admin/matches?page=1&limit=20&status=active&startDate=2024-01-01&endDate=2024-12-31
```

**Step 3: Admin monitors flagged conversations**
- Reviews reported conversations with severity and reason filtering
- Examines conversation context, message history, and participant details
- Prioritizes high-severity reports for immediate attention
- Tracks resolution progress and response times

*API Call:*
```
GET /api/admin/chats/flagged?page=1&limit=15&status=pending&severity=high
```

**Step 4: Admin investigates reported content**
- Clicks on flagged conversation to view complete message history
- Reviews user profiles and interaction patterns
- Assesses violation severity and appropriate response
- Documents findings for audit trail

*API Call:*
```
GET /api/admin/conversations/{conversationId}
```

**Step 5: Admin takes moderation actions**
- Updates report status based on investigation findings
- Applies appropriate actions: warning, suspension, or conversation deletion
- Adds detailed admin notes for transparency and compliance
- Escalates critical issues to higher management if needed

*API Call:*
```
PATCH /api/admin/chats/flagged/{reportId}
Body: {
  "status": "resolved",
  "adminNotes": "User warned for inappropriate content",
  "actionTaken": "warning_sent"
}
```

**Step 6: Admin handles offensive conversations**
- For severe violations, deletes entire conversations
- Removes all messages and deactivates conversation thread
- Creates audit record of deletion with reasoning
- Notifies affected users about content removal

*API Call:*
```
DELETE /api/admin/conversations/{conversationId}
Body: {
  "reason": "harassment",
  "adminNotes": "Conversation contained threats and harassment"
}
```

---

**Step 7: Admin reviews analytics and trends**
- Analyzes match success rates and conversation engagement
- Identifies trending violation types and high-risk users
- Monitors moderation effectiveness and response times
- Generates reports for management and compliance

*API Call:*
```
GET /api/admin/chats/flagged/analytics?period=30d
```

---

**Admin responsibilities:**
- Regular monitoring of match and chat activity
- Prompt response to flagged content (within 24 hours for high priority)
- Fair and consistent moderation decisions
- Documentation of all actions and reasoning
- Protection of user privacy while ensuring safety
- Compliance with platform policies and legal requirements

---

## Match & Chat Monitoring Workflow

### Match Connection Oversight

**Step 1: Daily Match Review**
- Admin reviews recent match activity and connection patterns
- Identifies potential issues (fake profiles, spam matching)
- Monitors match success rates and user engagement

**Step 2: Conversation Monitoring**
- Tracks conversation initiation and response rates
- Identifies inactive or problematic conversations
- Monitors for unusual messaging patterns

**Step 3: Proactive Moderation**
- Uses analytics to identify at-risk users or conversations
- Implements preventive measures for high-risk patterns
- Collaborates with user management team for comprehensive safety

---

### Flagged Content Management

**Step 1: Report Triage**
- New flagged reports automatically prioritized by severity
- High-severity reports reviewed within 4 hours
- Medium/low severity reviewed within 24 hours

**Step 2: Content Investigation**
- Complete review of flagged conversation and context
- User profile examination and history check
- Violation assessment using established guidelines

**Step 3: Resolution Implementation**
- Appropriate action based on violation severity
- Clear communication with affected users
- Documentation for audit and compliance

---

### Conversation Deletion Process

**Step 1: Severity Assessment**
- Determines if conversation deletion is necessary
- Considers alternative actions (warnings, suspensions)
- Documents reasoning for deletion decision

**Step 2: Safe Deletion**
- Removes all messages from conversation
- Deactivates conversation thread
- Maintains audit trail of deletion
- Preserves user privacy and data integrity

**Step 3: User Communication**
- Notifies participants about content removal
- Provides reasoning without revealing reporter details
- Offers appeal process for disputed deletions

---

### Analytics and Reporting

**Step 1: Performance Metrics**
- Match success rates and conversation engagement
- Flagged content resolution times
- Moderation effectiveness statistics

**Step 2: Trend Analysis**
- Identification of emerging violation patterns
- Geographic or demographic risk factors
- Seasonal variations in platform activity

**Step 3: Continuous Improvement**
- Policy updates based on analytics insights
- Training recommendations for moderation team
- Platform feature adjustments for better safety

---

### Status Flow Diagram

```
Match Created → Active Conversation → Flagged Report → Investigation → Resolution
     ↓              ↓                        ↓              ↓            ↓
  Inactive      No Response               Pending      Reviewing     Action Taken
     ↓              ↓                     (4hr SLA)    (24hr SLA)    (Immediate)
  Expired       Dead Chat                Investigating Resolution    User Notified
                                             ↓            ↓
                                        Dismissed    Conversation
                                        (Invalid)     Deleted
```

---

### Response Time SLAs

- **Critical Reports**: Review within 2 hours, resolution within 4 hours
- **High Priority**: Review within 4 hours, resolution within 12 hours
- **Medium Priority**: Review within 12 hours, resolution within 24 hours
- **Low Priority**: Review within 24 hours, resolution within 48 hours

### Key Features

- Real-time match and conversation monitoring
- Automated severity-based report prioritization
- Comprehensive conversation history access
- Safe conversation deletion with audit trails
- Advanced analytics and trend reporting
- Bulk moderation operations for efficiency
- Integration with user management system
- Automated notifications and alerts
- Compliance-ready audit logging
- Privacy protection for all users

#### Admin Module 4: Subscription & Payment Plans

**Endpoints for managing subscription plans, coupons, and payment gateways:**

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/admin/plans` | Get all plans with statistics |
| `POST` | `/api/admin/plans` | Create new plan |
| `PUT` | `/api/admin/plans/:planId` | Update plan |
| `DELETE` | `/api/admin/plans/:planId` | Deactivate plan |
| `GET` | `/api/admin/plans/analytics` | Get plan analytics |
| `GET` | `/api/admin/coupons` | Get all coupons with usage stats |
| `POST` | `/api/admin/coupons` | Create coupon |
| `PUT` | `/api/admin/coupons/:couponId` | Update coupon |
| `DELETE` | `/api/admin/coupons/:couponId` | Delete coupon |
| `GET` | `/api/admin/coupons/analytics` | Get coupon analytics |
| `GET` | `/api/admin/purchases` | Get purchase history with filters |
| `GET` | `/api/admin/purchases/analytics` | Get purchase analytics |
| `GET` | `/api/admin/purchases/:purchaseId` | Get purchase details |
| `GET` | `/api/admin/payment/config` | Get payment gateway config |
| `PUT` | `/api/admin/payment/razorpay` | Update Razorpay config |
| `PUT` | `/api/admin/payment/stripe` | Update Stripe config |
| `POST` | `/api/admin/payment/test-gateway` | Test payment gateway |
| `GET` | `/api/admin/payment/stats` | Get payment statistics |

**Example Requests:**

- **Create Plan** - `POST /api/admin/plans`
  ```json
  {
    "planName": "premium",
    "planPrice": 299,
    "planType": "monthly",
    "features": ["Unlimited Likes", "See Who Liked You", "Premium Filters"],
    "isActive": true
  }
  ```

- **Create Coupon** - `POST /api/admin/coupons`
  ```json
  {
    "code": "WELCOME50",
    "description": "50% off first month",
    "discountType": "percentage",
    "discountValue": 50,
    "applicablePlans": ["premium", "gold"],
    "usageLimit": 1000,
    "endDate": "2025-12-31"
  }
  ```

- **Get Purchase History** - `GET /api/admin/purchases?page=1&limit=20&status=active&startDate=2024-01-01&endDate=2024-12-31`

- **Update Payment Config** - `PUT /api/admin/payment/razorpay`
  ```json
  {
    "keyId": "rzp_test_xxx",
    "apiSecret": "secret_xxx",
    "testMode": true
  }
  ```

#### Admin Module 5: CMS & Page Management

**Endpoints for managing static pages and blog content:**

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/admin/cms/pages` | Get all static pages |
| `GET` | `/api/admin/cms/pages/:pageKey` | Get specific static page |
| `PUT` | `/api/admin/cms/pages/:pageKey` | Create/update static page with SEO |
| `GET` | `/api/admin/cms/blog` | Get all blog posts with filtering |
| `GET` | `/api/admin/cms/blog/:postId` | Get specific blog post |
| `POST` | `/api/admin/cms/blog` | Create new blog post |
| `PUT` | `/api/admin/cms/blog/:postId` | Update blog post |
| `DELETE` | `/api/admin/cms/blog/:postId` | Delete blog post |
| `GET` | `/pages/:pageKey` | Public: Get published page content |
| `GET` | `/blog` | Public: Get published blog posts |
| `GET` | `/blog/:slug` | Public: Get specific blog post |
| `GET` | `/blog-meta` | Public: Get blog categories and tags |

**Example Requests:**

- **Update Static Page** - `PUT /api/admin/cms/pages/about`
  ```json
  {
    "title": "About Us",
    "content": "<h1>About Our Dating App</h1><p>We connect people...</p>",
    "seoTitle": "About Us - Dating App",
    "seoDescription": "Learn more about our dating platform",
    "seoKeywords": ["dating", "relationships", "app"],
    "isPublished": true
  }
  ```

- **Create Blog Post** - `POST /api/admin/cms/blog`
  ```json
  {
    "title": "Dating Tips for 2025",
    "slug": "dating-tips-2025",
    "excerpt": "Modern dating advice for the digital age",
    "content": "<h2>Tip 1: Be authentic...</h2>",
    "category": "advice",
    "tags": ["dating", "tips", "relationships"],
    "seoTitle": "Dating Tips 2025 - Expert Advice",
    "seoDescription": "Discover the best dating tips for success",
    "seoKeywords": ["dating tips", "relationships", "advice"],
    "isPublished": true
  }
  ```

- **Get Published Blog Posts** - `GET /blog?page=1&limit=10&category=advice`

- **Update Blog Post** - `PUT /api/admin/cms/blog/:postId`
  ```json
  {
    "title": "Updated Dating Tips for 2025",
    "excerpt": "Updated modern dating advice",
    "content": "<h2>Updated Tip 1: Be authentic...</h2>",
    "category": "advice",
    "tags": ["dating", "tips", "relationships", "updated"],
    "seoTitle": "Updated Dating Tips 2025 - Expert Advice",
    "seoDescription": "Discover the latest dating tips for success",
    "isPublished": true
  }
  ```

#### Admin Module 6: Analytics & Dashboard Insights

**Endpoints for comprehensive platform analytics and dashboard insights:**

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/admin/analytics/users` | Get user analytics (active users, gender ratio, daily signups) |
| `GET` | `/api/admin/analytics/locations` | Get location analytics (most active cities/countries) |
| `GET` | `/api/admin/analytics/features` | Get feature usage analytics (top-used features) |
| `GET` | `/api/admin/analytics/trends` | Get trends and graphs (weekly/monthly data) |
| `GET` | `/api/admin/analytics/overview` | Get complete dashboard overview with all metrics |

**Example Requests:**

- **Get User Analytics** - `GET /api/admin/analytics/users?period=30d&startDate=2024-11-01&endDate=2024-12-01`
  - Returns active user counts, gender distribution, daily signup trends

- **Get Location Analytics** - `GET /api/admin/analytics/locations?period=7d&limit=10`
  - Returns most active cities and countries with user counts and engagement metrics

- **Get Feature Usage Analytics** - `GET /api/admin/analytics/features?period=monthly&startDate=2024-01-01&endDate=2024-12-01`
  - Returns top-used features with usage statistics and trends

- **Get Trends Data** - `GET /api/admin/analytics/trends?period=weekly&metrics=users,matches,messages&startDate=2024-10-01&endDate=2024-12-01`
  - Returns weekly/monthly trend data for graphs and charts

- **Get Dashboard Overview** - `GET /api/admin/analytics/overview?period=30d`
  - Returns comprehensive dashboard data including all key metrics and KPIs

### Analytics Data Types
- **User Metrics**: Total users, active users, new signups, gender ratio, age distribution
- **Engagement Metrics**: Daily active users, session duration, feature usage
- **Geographic Data**: User distribution by city, state, country
- **Feature Analytics**: Likes sent, matches created, messages exchanged, profile views
- **Revenue Metrics**: Subscription purchases, plan popularity, payment trends

### Analytics Periods
- **Daily**: Last 7/30 days
- **Weekly**: Last 4/12 weeks
- **Monthly**: Last 3/6/12 months
- **Custom**: Date range specified

### Key Dashboard Insights
- **Active Users**: Daily/weekly/monthly active user counts
- **Gender Ratio**: Male/female/non-binary distribution
- **Daily Signups**: New user registration trends
- **Most Active Cities/Countries**: Geographic user concentration
- **Top-Used Features**: Most popular app features and interactions
- **Graphs & Trends**: Visual representations of growth and engagement patterns

#### Analytics Dashboard Flow: Step-by-Step Guide

**How admins monitor platform performance and make data-driven decisions:**

---

**Step 1: Admin accesses analytics dashboard**
- Logs into admin panel and navigates to "Analytics" section
- Views high-level overview with key performance indicators (KPIs)
- Monitors real-time metrics and recent trends

*API Call:*
```
GET /api/admin/analytics/overview?period=7d
```

**Step 2: Admin reviews user growth metrics**
- Examines user acquisition and retention statistics
- Analyzes signup trends and user demographics
- Identifies growth patterns and potential issues

*API Call:*
```
GET /api/admin/analytics/users?period=monthly&startDate=2024-01-01&endDate=2024-12-01
```

**Step 3: Admin analyzes geographic distribution**
- Reviews user concentration by location
- Identifies most active cities and countries
- Plans targeted marketing or feature rollouts

*API Call:*
```
GET /api/admin/analytics/locations?period=30d&limit=20
```

**Step 4: Admin evaluates feature usage**
- Monitors which features are most popular
- Identifies underutilized features that may need improvement
- Tracks user engagement patterns

*API Call:*
```
GET /api/admin/analytics/features?period=weekly
```

**Step 5: Admin examines trends and patterns**
- Reviews weekly/monthly growth trends
- Analyzes seasonal patterns and anomalies
- Generates reports for management and stakeholders

*API Call:*
```
GET /api/admin/analytics/trends?period=monthly&metrics=users,matches,revenue
```

---

**Admin responsibilities:**
- Regular monitoring of key metrics and KPIs
- Identifying trends and opportunities for improvement
- Data-driven decision making for platform optimization
- Generating reports for management and investors
- Proactive identification of potential issues or growth opportunities

---

#### Admin Module 9: Feedback & Support Requests

**Endpoints for managing user support tickets:**

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/admin/support-tickets` | Get all support tickets with filtering |
| `GET` | `/api/admin/support-tickets/:id` | Get ticket details |
| `PUT` | `/api/admin/support-tickets/:id/assign` | Assign ticket to admin |
| `PUT` | `/api/admin/support-tickets/:id/status` | Update ticket status |
| `PUT` | `/api/admin/support-tickets/bulk-update` | Bulk update multiple tickets |
| `GET` | `/api/admin/support-tickets/:id/replies` | Get ticket replies |
| `POST` | `/api/admin/support-tickets/:id/reply` | Add reply to ticket |
| `PUT` | `/api/admin/support-tickets/:id/replies/:replyId` | Update reply |
| `DELETE` | `/api/admin/support-tickets/:id/replies/:replyId` | Delete reply |
| `GET` | `/api/admin/support-tickets/analytics` | Get support ticket analytics |

**Example Requests:**

- **Get Support Tickets** - `GET /api/admin/support-tickets?page=1&limit=10&status=open&priority=high`
  - Returns tickets with user details, categories, and assignment status

- **Assign Ticket** - `PUT /api/admin/support-tickets/:id/assign`
  ```json
  {
    "assignedTo": "admin_user_id"
  }
  ```

- **Update Ticket Status** - `PUT /api/admin/support-tickets/:id/status`
  ```json
  {
    "status": "in-progress",
    "priority": "medium"
  }
  ```

- **Add Reply to Ticket** - `POST /api/admin/support-tickets/:id/reply`
  ```json
  {
    "message": "Thank you for your feedback. We're working on this issue.",
    "isInternal": false,
    "attachments": ["url1", "url2"]
  }
  ```
  
- **Update Reply** - `PUT /api/admin/support-tickets/:id/replies/:replyId`
  ```json
  {
    "message": "Updated response with additional information",
    "isInternal": false,
    "attachments": ["updated_file.pdf"]
  }
  ```

- **Bulk Update Tickets** - `PUT /api/admin/support-tickets/bulk-update`
  ```json
  {
    "ticketIds": ["ticket1", "ticket2"],
    "updates": {
      "status": "resolved",
      "assignedTo": "admin_id"
    }
  }
  ```

### Ticket Status Flow
1. **Open**: New ticket submitted by user
2. **In-Progress**: Ticket assigned and being worked on
3. **Resolved**: Issue fixed, waiting for user confirmation
4. **Closed**: Ticket finalized and archived

### Priority Levels
- **Low**: Minor issues, feature requests
- **Medium**: Standard support issues
- **High**: Critical bugs, urgent problems
- **Urgent**: Immediate attention required

### Categories
- Technical Issues
- Account Problems
- Billing & Payments
- Feature Requests
- Bug Reports
- General Feedback

#### User Support Flow: Step-by-Step Guide

**How a user gets help with the dating app:**

---

**Step 1: User encounters a problem**
- App crashes, payment issue, account problem, or wants to give feedback
- User decides to contact support

**Step 2: User opens the support section**
- Goes to app menu → Help/Support → Contact Support
- Or finds "Report Issue" button in relevant sections

**Step 3: User fills out the support form**
- Selects category: "Technical Issues", "Account Problems", "Billing & Payments", etc.
- Chooses priority: "Urgent", "High", "Medium", "Low"
- Writes clear subject line
- Describes the problem in detail
- Attaches screenshots, error logs, or other files

*What the user sees:*
```
Category: Technical Issues
Priority: High
Subject: App crashes when opening chat
Description: Every time I try to open a conversation, the app crashes immediately. This started after the latest update. I'm using iPhone 12 with iOS 15.2.

[Attach screenshot of crash]
[Attach device info if available]
```

**Step 4: User submits the ticket**
- Clicks "Submit" button
- Gets confirmation: "Ticket created successfully! Ticket #TICK-2025-0001"
- Receives email confirmation with ticket number

*API Call:*
```
POST /api/user/submit-feedback
Body: {
  "category": "Technical Issues",
  "priority": "high",
  "subject": "App crashes when opening chat",
  "description": "Every time I try to open a conversation, the app crashes immediately...",
  "attachments": ["crash_screenshot.jpg"]
}
```

---

**Step 5: User tracks their ticket**
- Goes to "My Tickets" or "Support History" section
- Sees ticket status: "Submitted" → "Open" → "In Progress" → "Resolved"
- Can view all their previous tickets

*API Call:*
```
GET /api/user/support-tickets
GET /api/user/support-tickets/{ticket_id}
```

**Step 6: User receives admin response**
- Gets push notification: "New reply on your support ticket"
- Gets email notification
- Can read admin's response in the app
- Admin might provide solutions, ask for more info, or give timeline

**Step 7: User replies if needed**
- Can add more details, answer questions, or provide requested information
- Can attach additional files
- Conversation continues until issue is resolved

*API Call:*
```
POST /api/user/support-tickets/{ticket_id}/reply
Body: {
  "message": "Thanks for the quick response. I tried force-closing but it still crashes. Here's the error log you requested.",
  "attachments": ["error_log.txt"]
}
```

---

**Step 8: User gets resolution**
- Admin marks ticket as "Resolved"
- User gets notification that issue is fixed
- Can see what was done to resolve it
- Option to reopen if problem persists

**Step 9: User closes or confirms**
- Can mark ticket as closed if satisfied
- Or provide final feedback
- Ticket gets archived but remains searchable

---

**What users can expect:**
- Urgent issues: Response within 1 hour
- High priority: Response within 4 hours
- Medium priority: Response within 24 hours
- Low priority: Response within 48 hours
- Email notifications for all updates
- Ability to track progress anytime
- Professional, helpful support team

---

#### Admin Module 10: Admin Role & Permissions Management

**Endpoints for managing admin users, roles, permissions, and login tracking:**

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/admin/staff` | Get all staff members with filtering and pagination |
| `GET` | `/api/admin/staff/stats` | Get staff statistics and role breakdown |
| `GET` | `/api/admin/staff/:staffId` | Get detailed staff member information |
| `POST` | `/api/admin/staff` | Create new staff member |
| `PUT` | `/api/admin/staff/:staffId` | Update staff member details |
| `DELETE` | `/api/admin/staff/:staffId` | Delete staff member |
| `PATCH` | `/api/admin/staff/:staffId/status` | Update staff member status (active/inactive) |
| `PATCH` | `/api/admin/staff/:staffId/permissions` | Update staff member permissions |
| `GET` | `/api/admin/staff/:staffId/login-history` | Get staff login history |
| `GET` | `/api/admin/profile` | Get current staff member's profile |
| `PUT` | `/api/admin/profile` | Update current staff member's profile |

**Role Hierarchy:**
- **Super Admin**: Full system access, can manage all staff and permissions
- **Admin**: High-level access to most modules except staff management
- **Moderator**: Focused on user moderation, reports, matches, and support
- **CMS Admin**: Content management focused (pages, blog posts, analytics)

**Example Requests:**

- **Create Staff Member** - `POST /api/admin/staff`
  ```json
  {
    "name": "John Moderator",
    "email": "john@datingapp.com",
    "mobile": "9876543210",
    "password": "securepass123",
    "role": "moderator",
    "department": "Content Moderation"
  }
  ```

- **Update Staff Permissions** - `PATCH /api/admin/staff/:staffId/permissions`
  ```json
  {
    "users": {
      "view": true,
      "edit": false,
      "delete": false,
      "ban": true
    },
    "reports": {
      "view": true,
      "moderate": true
    },
    "matches": {
      "view": true,
      "moderate": true
    },
    "support": {
      "view": true,
      "respond": true
    }
  }
  ```

- **Get Staff Login History** - `GET /api/admin/staff/:staffId/login-history?page=1&limit=10`
  - Returns paginated login history with timestamps, IP addresses, and session durations

- **Update Profile** - `PUT /api/admin/profile`
  ```json
  {
    "name": "Updated Name",
    "mobile": "1234567890",
    "department": "Updated Department"
  }
  ```

### Permission Modules
- **Users**: view, edit, delete, ban
- **Reports**: view, moderate
- **Matches**: view, moderate
- **CMS**: view, edit, publish
- **Plans**: view, edit
- **Payments**: view, configure
- **Analytics**: view
- **Support**: view, respond
- **Staff**: view, manage

### Login History Tracking
- **Login Time**: When staff member logged in
- **IP Address**: Client IP address
- **User Agent**: Browser/device information
- **Session Duration**: Time spent in session (calculated on logout)
- **Last Login**: Most recent login information

### Security Features
- **Role-based Access Control (RBAC)**: Hierarchical permission system
- **Permission-based Authorization**: Granular control over module access
- **Login History**: Complete audit trail of admin activities
- **Session Tracking**: Monitor admin session durations
- **Account Status**: Active/inactive status management

#### Admin Role & Permissions Flow: Step-by-Step Guide

**How super admins manage staff roles and permissions:**

---

**Step 1: Super admin creates staff accounts**
- Logs into admin panel with super admin credentials
- Navigates to "Staff Management" section
- Creates new staff accounts with appropriate roles

*API Call:*
```
POST /api/admin/staff
Body: {
  "name": "Sarah Moderator",
  "email": "sarah@datingapp.com",
  "mobile": "5551234567",
  "password": "tempPass123!",
  "role": "moderator",
  "department": "User Safety"
}
```

**Step 2: Super admin assigns permissions**
- Reviews default permissions assigned based on role
- Customizes permissions for specific staff members
- Grants or restricts access to different modules

*API Call:*
```
PATCH /api/admin/staff/{staffId}/permissions
Body: {
  "users": { "view": true, "edit": false, "ban": true },
  "reports": { "view": true, "moderate": true },
  "matches": { "view": true, "moderate": true },
  "support": { "view": true, "respond": true }
}
```

**Step 3: Super admin monitors staff activity**
- Reviews login history and session activity
- Tracks which staff members are active
- Monitors permission usage and access patterns

*API Call:*
```
GET /api/admin/staff/{staffId}/login-history
```

**Step 4: Super admin manages staff lifecycle**
- Updates staff information and roles as needed
- Deactivates accounts for inactive staff
- Removes access for terminated employees

*API Call:*
```
PATCH /api/admin/staff/{staffId}/status
Body: { "status": "inactive" }
```

---

**Staff member profile management:**

**Step 1: Staff member updates profile**
- Logs into admin panel
- Updates personal information and preferences
- Changes contact information

*API Call:*
```
PUT /api/admin/profile
Body: {
  "name": "Updated Name",
  "mobile": "9876543210",
  "department": "Updated Department"
}
```

---

**Admin responsibilities:**
- Maintain accurate staff records and permissions
- Regularly review and update access levels
- Monitor login activity for security
- Ensure proper role assignments
- Audit permission changes and access logs

---

## Admin Panel Modules

The dating app includes a comprehensive admin panel with role-based access control for managing all aspects of the platform. The admin system supports hierarchical permissions with Super Admin, Admin, Moderator, and CMS Admin roles.

### Admin Authentication & Authorization

**Admin Login Process:**
- Separate admin authentication endpoint: `POST /api/admin/auth/login`
- JWT-based authentication with role-based middleware
- Login history tracking and session management

**Role Hierarchy:**
- **Super Admin**: Full system access, manages all staff and permissions
- **Admin**: High-level access to most modules except staff management  
- **Moderator**: User moderation, reports, matches, and support tickets
- **CMS Admin**: Content management (pages, blog posts, analytics)

---

### Admin Module 1: User Management

**Endpoints for comprehensive user management and moderation:**

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/admin/users` | Get all users with basic info and pagination |
| `GET` | `/api/admin/users/search` | Advanced search and filter users |
| `GET` | `/api/admin/users/:userId/details` | Get detailed user profile information |
| `GET` | `/api/admin/users/:userId/matches` | View user's match connections |
| `GET` | `/api/admin/users/:userId/activity` | Get user activity logs and statistics |
| `PATCH` | `/api/admin/users/:userId/approve` | Approve, reject, suspend, or activate user profiles |
| `POST` | `/api/admin/users/bulk-action` | Bulk approve/reject multiple profiles |
| `POST` | `/api/admin/users/:userId/ban` | Ban user (temporary or permanent) |
| `DELETE` | `/api/admin/users/:userId/ban` | Unban user |
| `GET` | `/api/admin/users/banned` | Get list of all banned users |
| `PATCH` | `/api/admin/users/:userId/status` | Update user status |
| `DELETE` | `/api/admin/users/:userId` | Permanently delete user |

**Example Requests:**

- **Get All Users** - `GET /api/admin/users?page=1&limit=20`
  - Returns paginated list of all users with basic information

- **Advanced User Search** - `GET /api/admin/users/search?search=john&gender=male&status=Active&plan=premium&ageMin=25&ageMax=35&city=Delhi`
  - Advanced filtering with multiple criteria and pagination

- **Approve/Reject Profile** - `PATCH /api/admin/users/:userId/approve`
  ```json
  {
    "action": "approve",
    "reason": "Profile meets all requirements"
  }
  ```

- **Bulk Profile Actions** - `POST /api/admin/users/bulk-action`
  ```json
  {
    "userIds": ["user1", "user2", "user3"],
    "action": "suspend",
    "reason": "Bulk suspension for policy violations"
  }
  ```

- **Ban User** - `POST /api/admin/users/:userId/ban`
  ```json
  {
    "banType": "temporary",
    "banDuration": 30,
    "reason": "Violation of community guidelines"
  }
  ```

### User Status Flow
1. **Active**: User account is fully functional
2. **Suspended**: User temporarily blocked (can be reactivated)
3. **Rejected**: Profile rejected during approval process
4. **Banned**: User permanently removed from platform

---

### Admin Module 2: Reported Users & Moderation

**Endpoints for managing reported users and moderation actions:**

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/admin/reports` | Get all reported users with filtering options |
| `GET` | `/api/admin/reports/:id` | Get specific report details |
| `PUT` | `/api/admin/reports/:id/status` | Update report status and take moderation action |
| `PUT` | `/api/admin/reports/bulk-update` | Bulk update multiple reports |
| `GET` | `/api/admin/reports/analytics` | Get reporting analytics |
| `GET` | `/api/admin/users/:id/profile` | View detailed user profile for moderation |
| `POST` | `/api/user/report-user` | User reports another user |
| `GET` | `/api/user/my-reports` | User views their submitted reports |

**Report Status Flow:**
1. **Pending**: New report submitted, awaiting review
2. **Under Review**: Admin is investigating the report
3. **Action Taken**: Moderation action applied (warned/banned)
4. **Resolved**: Report handled and closed
5. **Dismissed**: Report found to be invalid

---

### Admin Module 3: Match & Chat Monitoring

**Endpoints for monitoring user matches and moderating conversations:**

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/admin/matches` | Get all match connections with filtering options |
| `GET` | `/api/admin/matches/analytics` | Get match analytics and statistics |
| `GET` | `/api/admin/chats/flagged` | Get all flagged/reported chats |
| `GET` | `/api/admin/chats/flagged/analytics` | Get flagged chat analytics |
| `PATCH` | `/api/admin/chats/flagged/:reportId` | Update flagged chat status |
| `GET` | `/api/admin/conversations/:conversationId` | Get conversation details with messages |
| `DELETE` | `/api/admin/conversations/:conversationId` | Delete offensive conversation |

**Flagged Chat Status Flow:**
1. **Pending**: New report submitted, awaiting review
2. **Investigating**: Admin is reviewing the conversation
3. **Resolved**: Issue has been addressed
4. **Dismissed**: Report found to be invalid

---

### Admin Module 4: Subscription & Payment Plans

**Endpoints for managing subscription plans, coupons, and payment gateways:**

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/admin/plans` | Get all plans with statistics |
| `POST` | `/api/admin/plans` | Create new plan |
| `PUT` | `/api/admin/plans/:planId` | Update plan |
| `DELETE` | `/api/admin/plans/:planId` | Deactivate plan |
| `GET` | `/api/admin/plans/analytics` | Get plan analytics |
| `GET` | `/api/admin/coupons` | Get all coupons with usage stats |
| `POST` | `/api/admin/coupons` | Create coupon |
| `PUT` | `/api/admin/coupons/:couponId` | Update coupon |
| `DELETE` | `/api/admin/coupons/:couponId` | Delete coupon |
| `GET` | `/api/admin/coupons/analytics` | Get coupon analytics |
| `GET` | `/api/admin/purchases` | Get purchase history with filters |
| `GET` | `/api/admin/purchases/analytics` | Get purchase analytics |
| `GET` | `/api/admin/purchases/:purchaseId` | Get purchase details |
| `GET` | `/api/admin/payment/config` | Get payment gateway config |
| `PUT` | `/api/admin/payment/razorpay` | Update Razorpay config |
| `PUT` | `/api/admin/payment/stripe` | Update Stripe config |
| `POST` | `/api/admin/payment/test-gateway` | Test payment gateway |
| `GET` | `/api/admin/payment/stats` | Get payment statistics |

---

### Admin Module 5: CMS & Page Management

**Endpoints for managing static pages and blog content:**

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/admin/cms/pages` | Get all static pages |
| `GET` | `/api/admin/cms/pages/:pageKey` | Get specific static page |
| `PUT` | `/api/admin/cms/pages/:pageKey` | Create/update static page with SEO |
| `GET` | `/api/admin/cms/blog` | Get all blog posts with filtering |
| `GET` | `/api/admin/cms/blog/:postId` | Get specific blog post |
| `POST` | `/api/admin/cms/blog` | Create new blog post |
| `PUT` | `/api/admin/cms/blog/:postId` | Update blog post |
| `DELETE` | `/api/admin/cms/blog/:postId` | Delete blog post |
| `GET` | `/pages/:pageKey` | Public: Get published page content |
| `GET` | `/blog` | Public: Get published blog posts |
| `GET` | `/blog/:slug` | Public: Get specific blog post |
| `GET` | `/blog-meta` | Public: Get blog categories and tags |

---

### Admin Module 6: Analytics & Dashboard Insights

**Endpoints for comprehensive platform analytics and dashboard insights:**

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/admin/analytics/users` | Get user analytics (active users, gender ratio, daily signups) |
| `GET` | `/api/admin/analytics/locations` | Get location analytics (most active cities/countries) |
| `GET` | `/api/admin/analytics/features` | Get feature usage analytics (top-used features) |
| `GET` | `/api/admin/analytics/trends` | Get trends and graphs (weekly/monthly data) |
| `GET` | `/api/admin/analytics/overview` | Get complete dashboard overview with all metrics |

**Analytics Data Types:**
- **User Metrics**: Total users, active users, new signups, gender ratio, age distribution
- **Engagement Metrics**: Daily active users, session duration, feature usage
- **Geographic Data**: User distribution by city, state, country
- **Feature Analytics**: Likes sent, matches created, messages exchanged, profile views
- **Revenue Metrics**: Subscription purchases, plan popularity, payment trends

---

### Admin Module 7: Admin Role & Permissions Management

**Endpoints for managing admin users, roles, permissions, and login tracking:**

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/admin/staff` | Get all staff members with filtering and pagination |
| `GET` | `/api/admin/staff/stats` | Get staff statistics and role breakdown |
| `GET` | `/api/admin/staff/:staffId` | Get detailed staff member information |
| `POST` | `/api/admin/staff` | Create new staff member |
| `PUT` | `/api/admin/staff/:staffId` | Update staff member details |
| `DELETE` | `/api/admin/staff/:staffId` | Delete staff member |
| `PATCH` | `/api/admin/staff/:staffId/status` | Update staff member status (active/inactive) |
| `PATCH` | `/api/admin/staff/:staffId/permissions` | Update staff member permissions |
| `GET` | `/api/admin/staff/:staffId/login-history` | Get staff login history |
| `GET` | `/api/admin/profile` | Get current staff member's profile |
| `PUT` | `/api/admin/profile` | Update current staff member's profile |

**Role Hierarchy:**
- **Super Admin**: Full system access, can manage all staff and permissions
- **Admin**: High-level access to most modules except staff management
- **Moderator**: Focused on user moderation, reports, matches, and support
- **CMS Admin**: Content management focused (pages, blog posts, analytics)

**Permission Modules:**
- **Users**: view, edit, delete, ban
- **Reports**: view, moderate
- **Matches**: view, moderate
- **CMS**: view, edit, publish
- **Plans**: view, edit
- **Payments**: view, configure
- **Analytics**: view
- **Support**: view, respond
- **Staff**: view, manage

**Example Requests:**

- **Create Staff Member** - `POST /api/admin/staff`
  ```json
  {
    "name": "John Moderator",
    "email": "john@datingapp.com",
    "mobile": "9876543210",
    "password": "securepass123",
    "role": "moderator",
    "department": "Content Moderation"
  }
  ```

- **Update Staff Permissions** - `PATCH /api/admin/staff/:staffId/permissions`
  ```json
  {
    "users": {
      "view": true,
      "edit": false,
      "delete": false,
      "ban": true
    },
    "reports": {
      "view": true,
      "moderate": true
    },
    "matches": {
      "view": true,
      "moderate": true
    },
    "support": {
      "view": true,
      "respond": true
    }
  }
  ```

- **Get Staff Login History** - `GET /api/admin/staff/:staffId/login-history?page=1&limit=10`
  - Returns paginated login history with timestamps, IP addresses, and session durations

**Security Features:**
- **Role-based Access Control (RBAC)**: Hierarchical permission system
- **Permission-based Authorization**: Granular control over module access
- **Login History**: Complete audit trail of admin activities
- **Session Tracking**: Monitor admin session durations
- **Account Status**: Active/inactive status management

#### Admin Role & Permissions Flow: Step-by-Step Guide

**How super admins manage staff roles and permissions:**

---

**Step 1: Super admin creates staff accounts**
- Logs into admin panel with super admin credentials
- Navigates to "Staff Management" section
- Creates new staff accounts with appropriate roles

*API Call:*
```
POST /api/admin/staff
Body: {
  "name": "Sarah Moderator",
  "email": "sarah@datingapp.com",
  "mobile": "8933833636",
  "password": "tempPass123!",
  "role": "moderator",
  "department": "User Safety"
}
```

**Step 2: Super admin assigns permissions**
- Reviews default permissions assigned based on role
- Customizes permissions for specific staff members
- Grants or restricts access to different modules

*API Call:*
```
PATCH /api/admin/staff/{staffId}/permissions
Body: {
  "users": { "view": true, "edit": false, "ban": true },
  "reports": { "view": true, "moderate": true },
  "matches": { "view": true, "moderate": true },
  "support": { "view": true, "respond": true }
}
```

**Step 3: Super admin monitors staff activity**
- Reviews login history and session activity
- Tracks which staff members are active
- Monitors permission usage and access patterns

*API Call:*
```
GET /api/admin/staff/{staffId}/login-history
```

**Step 4: Super admin manages staff lifecycle**
- Updates staff information and roles as needed
- Deactivates accounts for inactive staff
- Removes access for terminated employees

*API Call:*
```
PATCH /api/admin/staff/{staffId}/status
Body: { "status": "inactive" }
```

---

**Staff member profile management:**

**Step 1: Staff member updates profile**
- Logs into admin panel
- Updates personal information and preferences
- Changes contact information

*API Call:*
```
PUT /api/admin/profile
Body: {
  "name": "Updated Name",
  "mobile": "9876543210",
  "department": "Updated Department"
}
```

---

**Admin responsibilities:**
- Maintain accurate staff records and permissions
- Regularly review and update access levels
- Monitor login activity for security
- Ensure proper role assignments
- Audit permission changes and access logs

---

### Admin Module 8: Support Ticket Management

**Endpoints for managing user support tickets:**

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/admin/support-tickets` | Get all support tickets with filtering |
| `GET` | `/api/admin/support-tickets/:id` | Get ticket details |
| `PUT` | `/api/admin/support-tickets/:id/assign` | Assign ticket to admin |
| `PUT` | `/api/admin/support-tickets/:id/status` | Update ticket status |
| `PUT` | `/api/admin/support-tickets/bulk-update` | Bulk update multiple tickets |
| `GET` | `/api/admin/support-tickets/:id/replies` | Get ticket replies |
| `POST` | `/api/admin/support-tickets/:id/reply` | Add reply to ticket |
| `PUT` | `/api/admin/support-tickets/:id/replies/:replyId` | Update reply |
| `DELETE` | `/api/admin/support-tickets/:id/replies/:replyId` | Delete reply |
| `GET` | `/api/admin/support-tickets/analytics` | Get support ticket analytics |

**Ticket Status Flow:**
1. **Open**: New ticket submitted by user
2. **In-Progress**: Ticket assigned and being worked on
3. **Resolved**: Issue fixed, waiting for user confirmation
4. **Closed**: Ticket finalized and archived

**Priority Levels:**
- **Low**: Minor issues, feature requests
- **Medium**: Standard support issues
- **High**: Critical bugs, urgent problems
- **Urgent**: Immediate attention required

---

## Database Models

### Core Models
- **User**: User profiles, authentication, preferences
- **Match**: User match connections and status
- **Conversation**: Chat conversations between matched users
- **Message**: Individual chat messages
- **Like**: Like/swipe interactions
- **Plan**: Subscription plans and features
- **Payment**: Payment transactions and history

### Admin Models
- **Admin**: Admin user accounts and permissions
- **FlaggedChat**: Reported inappropriate conversations
- **SupportTicket**: User support requests and tickets
- **TicketReply**: Replies and conversations on support tickets


## Support Ticket System Workflow

### User Journey: Getting Help

**Step 1: Creating a Support Ticket**
- User opens the app and navigates to Help/Support section
- Clicks "New Ticket" or "Report Issue" button
- Fills out the support form:
  - Title/Subject: Brief description of the issue
  - Description: Detailed explanation of the problem
  - Category: Technical Issues, Account Problems, Billing, Feature Requests, etc.
  - Priority: Urgent, High, Medium, Low
  - Attachments: Screenshots, error logs, or other files (optional)

*API Call:*
```
POST /api/user/submit-feedback
Body: {
  "category": "Technical Issues",
  "subject": "App crashes when opening chat",
  "description": "App crashes immediately when trying to open conversations",
  "priority": "high",
  "attachments": ["crash_screenshot.jpg"]
}
```

**Step 2: Tracking Ticket Status**
- User goes to "My Tickets" section in the app
- Views all their submitted tickets with current status
- Can see ticket details, conversation history, and updates

*API Call:*
```
GET /api/user/support-tickets
GET /api/user/support-tickets/{ticket_id}
```

**Step 3: Communicating with Support**
- User receives notifications when admin replies
- Can reply to admin messages with additional information
- Can attach more files if needed
- Conversation continues until issue is resolved

*API Call:*
```
POST /api/user/support-tickets/{ticket_id}/reply
Body: {
  "message": "Thanks for the response. I tried the suggested fix but still getting the error.",
  "attachments": ["error_log.txt"]
}
```

**Step 4: Providing Feedback**
- Once ticket is resolved, user can rate the support experience
- Optional feedback comments to help improve service
- Ticket gets archived for future reference

*API Call:*
```
POST /api/user/support-tickets/{ticket_id}/feedback
Body: {
  "rating": 5,
  "comment": "Excellent support, very helpful!"
}
```

---

### Admin Workflow: Managing Support Tickets

**Step 1: Viewing All Tickets**
- Admin logs into dashboard and goes to Support section
- Views all incoming tickets with filtering options:
  - Status: open, in_progress, waiting_for_user, resolved, closed
  - Priority: urgent, high, medium, low
  - Category: technical, billing, account, feature_request
  - Date range and search functionality

*API Call:*
```
GET /api/admin/support-tickets?page=1&limit=20&status=open&priority=urgent
```

**Step 2: Assigning Tickets**
- Admin selects unassigned ticket
- Assigns to themselves or team member
- Sets appropriate priority level
- Status automatically changes to "in_progress"

*API Call:*
```
PUT /api/admin/support-tickets/{ticket_id}/assign
Body: {
  "assignedTo": "admin_user_id",
  "priority": "high"
}
```

**Step 3: Reviewing Ticket Details**
- Admin clicks on ticket to view full details
- Sees user profile, complete conversation thread
- Reviews attachments and ticket history
- Can view internal notes from team members

*API Call:*
```
GET /api/admin/support-tickets/{ticket_id}
```

**Step 4: Investigating and Responding**
- Admin researches the issue (check logs, test functionality, etc.)
- Adds internal notes for team collaboration (invisible to user)
- Sends public reply to user with solutions or questions
- Updates ticket status as needed

*API Calls:*
```
POST /api/admin/support-tickets/{ticket_id}/reply
Body: {
  "message": "We're investigating this crash issue. Can you please provide your device model and iOS version?",
  "isInternal": false
}

POST /api/admin/support-tickets/{ticket_id}/reply
Body: {
  "message": "Checked user account - confirmed iOS 15.2 compatibility issue",
  "isInternal": true
}
```

**Step 5: Updating Ticket Status**
- Admin changes status based on progress:
  - `in_progress`: Actively working on the issue
  - `waiting_for_user`: Need user response
  - `resolved`: Issue has been fixed
  - `closed`: Ticket finalized

*API Call:*
```
PUT /api/admin/support-tickets/{ticket_id}/status
Body: {
  "status": "resolved",
  "priority": "medium"
}
```

**Step 6: Bulk Operations**
- Admin can select multiple tickets for batch operations
- Assign to team members, change status, or update priority
- Useful for handling similar issues or mass updates

*API Call:*
```
PUT /api/admin/support-tickets/bulk-update
Body: {
  "ticketIds": ["id1", "id2", "id3"],
  "updates": {
    "status": "resolved",
    "assignedTo": "admin_id"
  }
}
```

---

### Ticket Lifecycle Phases

**1. Creation Phase**
- User submits ticket → Status: `open`
- Auto-generated ticket number assigned

**2. Triage Phase**
- Admin reviews → Assigns to team member → Status: `in_progress`

**3. Investigation Phase**
- Admin researches issue → Adds internal notes → May ask user for more info

**4. Communication Phase**
- Admin ↔ User exchange messages → Status updates as needed

**5. Resolution Phase**
- Admin provides solution → Status: `resolved`

**6. Feedback Phase**
- User rates support experience → Optional comments

**7. Closure Phase**
- Auto-close after 7 days OR manual close → Status: `closed`

---

### Status Flow Diagram

```
open (new ticket submitted)
    ↓ [Admin assigns ticket]
in_progress (admin working on it)
    ↓ [Admin sends reply]
waiting_for_user (need user response)
    ↓ [User replies]
in_progress (admin continues work)
    ↓ [Issue resolved]
resolved (solution provided)
    ↓ [User feedback given]
closed (ticket archived)
```

---

### Response Time SLAs

- **Urgent**: Response within 1 hour
- **High**: Response within 4 hours
- **Medium**: Response within 24 hours
- **Low**: Response within 48 hours

### Key Features

- Real-time notifications for all updates
- File attachment support throughout conversation
- Internal team collaboration notes
- Comprehensive audit trail
- Priority-based ticket handling
- Bulk operations for efficiency
- Performance analytics and reporting