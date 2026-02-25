# Zendesk Messaging Conversation Extension

A Cloudflare Worker that generates a dynamic webview for Zendesk AI Agents Advanced. This webview is sent directly in the conversation to display and manage conversation metadata.

## Features

- 📊 Display current conversation metadata as a log (system fields filtered out)
- ✏️ Add new metadata fields (color and movie)
- 🔄 Edit existing metadata (first field is editable)
- 💾 Save metadata to conversation via Smooch/Sunshine Conversations API
- 🖥️ Renders as HTML webview sent directly in the conversation
- 🎨 Tabbed interface: Form view (default) and Logs view for debugging
- 💬 Posts formatted submission message as customer (with line breaks) for AI Agent to react
- 🔍 Verbose debug logging to troubleshoot issues
- 🎯 Works with AI Agents Advanced dialogue builder webview actions
- 🛡️ Automatically filters system metadata (userId, origin_source_integration, etc.)
- 🔐 Security validation: Verifies user access to conversations via Smooch API

## Setup

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Secrets

#### For Local Development

Create a `.dev.vars` file (copy from `.dev.vars.example`):

```bash
cp .dev.vars.example .dev.vars
```

Edit `.dev.vars` and add your Smooch API credentials:

```
SMOOCH_APP_ID=your_actual_app_id
SMOOCH_KEY_ID=your_actual_key_id
SMOOCH_SECRET=your_actual_secret
```

#### For Production Deployment

Set secrets using Wrangler CLI:

```bash
wrangler secret put SMOOCH_APP_ID
wrangler secret put SMOOCH_KEY_ID
wrangler secret put SMOOCH_SECRET
```

### 3. Get Smooch API Credentials

1. Go to your Zendesk Admin Center
2. Navigate to Channels > Messaging and social > Sunshine Conversations API
3. Create an API key with appropriate permissions
4. Copy the Key ID and Secret

## Development

Run the worker locally:

```bash
npm run dev
```

The worker will be available at `http://localhost:8787`

## Deployment

Deploy to Cloudflare Workers:

```bash
npm run deploy
```

## Usage

### Configure in AI Agents Advanced Dialogue Builder

1. Open your AI Agent in the dialogue builder
2. Navigate to the block where you want to show the webview
3. Add a **"Add a webview"** action (block-level action)
4. Configure the webview:
   - **URL**: `https://your-worker.workers.dev/pull?userId={{user.id}}&conversationId={{conversation.id}}`
   - **Height**: Choose appropriate size (e.g., "tall" or "full")
   - The `{{user.id}}` and `{{conversation.id}}` variables will be replaced with actual values at runtime
5. The webview will be sent as a message in the conversation when this block is reached

**Important**: Use the template variables `{{user.id}}` and `{{conversation.id}}` for security validation. Common variables include:
- `{{user.id}}` - The user ID (required for security validation)
- `{{conversation.id}}` - The conversation ID (required)
- `{{metadata.your_field}}` - Any custom metadata fields you've defined

**Note**: System metadata like `userId`, `origin_source_integration`, and fields starting with `_` are automatically filtered out and won't appear in the form.

If you're unsure about the variable name, check the **Logs tab** in the webview to see what parameters are being passed.

### Webview Behavior

When the webview is displayed in the conversation:

**Form Tab (Default View):**
- Displays filtered conversation metadata (system fields excluded)
- Shows two input fields for adding new metadata: Color and Movie
- If metadata exists, shows the first field as editable with its current value (prefilled)
- Submit button to save changes

**Logs Tab:**
- Detailed debug log showing all request processing steps
- Raw metadata view including all system fields
- Helpful for troubleshooting and development

The webview appears as an interactive HTML form within the chat message with tabs to switch between form and logs.

When the customer submits the form:
- Saves new color and movie values to conversation metadata via Smooch API
- Updates any edited metadata fields
- Posts a message to the conversation **as the customer** with a summary of what was submitted
- This allows the AI Agent to react to the submission as if the customer typed it
- Reloads the webview with updated metadata
- Shows success message

**Note**: The webview is sent as a message to the customer in the conversation, not as a side panel for agents.

**AI Agent Handoff**: After form submission, a formatted message with line breaks is posted **as the customer** to the conversation:

```
I submitted the form:

• Color: Blue
• Movie: Inception
```

This triggers the AI Agent to respond, allowing you to use intents, conditions, or pattern matching in your dialogue builder to continue the flow based on the customer's selections.

## Security

### Access Validation

The extension validates that users can only access conversations they're participants in:

**How it works:**
1. Both `userId` and `conversationId` are required in all requests
2. Before processing any request, the worker validates access via Smooch API
3. Checks if the userId is a participant in the specified conversation
4. Returns "Access Denied" (403) if validation fails
5. Only proceeds if the user is confirmed as a participant

**Security benefits:**
- ✅ Prevents unauthorized access to conversation metadata
- ✅ Contextual authorization (user-conversation specific)
- ✅ No shared secrets that can leak
- ✅ Each request is independently validated
- ✅ Fail-closed design (errors deny access)

**What happens if validation fails:**
- User sees "Access Denied" message
- Request is logged in the Logs tab for debugging
- No conversation data is exposed

**Configuration:**
- If Smooch credentials (`SMOOCH_APP_ID`, `SMOOCH_KEY_ID`, `SMOOCH_SECRET`) are configured, validation is enforced
- If credentials are missing, requests proceed with a warning (for testing only)
- In production, always configure credentials to enable security validation

## API Endpoints

### GET or POST /pull
**Webview endpoint** - Use this URL in the dialogue builder. Returns HTML with:
- Debug log section
- Current metadata display
- Input fields for new metadata (Color, Movie)
- Editable field for first existing metadata
- Submit button

Parameters (required):
- `userId` - User identifier (validates access)
- `conversationId` - Conversation identifier

Parameters (optional):
- Any other custom parameters from the dialogue builder

### POST /action
Form submission endpoint. Automatically called when form is submitted:
- Accepts both JSON and form-encoded data
- Validates user access before processing
- Updates conversation metadata via Smooch API
- Returns HTML page with success status and updated metadata

## How It Works

1. **Dialogue Builder Trigger**: In your AI Agent dialogue, you add a "Add a webview" action pointing to `/pull`
2. **Webview Sent**: Zendesk sends the webview as a message in the conversation
3. **Customer Interaction**: Customer sees the HTML form in their chat and can fill it out
4. **Form Submission**: When submitted, data is posted to `/action` endpoint
5. **Metadata Update**: Worker calls Smooch API to update conversation metadata
6. **Message Posted**: Worker posts a summary message to the conversation (as business): "Customer submitted: Color: Blue, Movie: Inception"
7. **AI Agent Continues**: The AI Agent sees this message and can use it to continue the dialogue flow
8. **Result Display**: Updated webview shows success and new metadata

### Example Dialogue Flow

```
AI Agent: "Please fill out your preferences in the form below"
[Webview appears with form]

Customer: [Fills out form: Color: Blue, Movie: Inception, clicks Submit]

Customer: "I submitted the form:

          • Color: Blue
          • Movie: Inception"
          ↑ (Posted automatically by the worker with line breaks)

AI Agent: "Thanks! I see you like the color Blue and the movie Inception.
          Based on that, I recommend..."
```

The AI Agent can use intents, conditions, or pattern matching to detect the "I submitted the form:" message from the customer and extract the values to continue the conversation flow. Since it appears as a customer message with proper line breaks, the AI Agent naturally reacts to it as part of the conversation.

### Metadata Filtering

The extension automatically filters out system metadata fields to prevent accidental editing:
- `userId`, `user_id` - User identifiers
- `origin_source_integration`, `origin_source` - Source tracking fields
- `conversationId`, `conversation_id` - Conversation identifiers
- Any field starting with `_` (underscore) - Internal fields

Only your custom metadata fields (like `color`, `movie`, etc.) will be displayed and editable in the form.

## Environment Variables

| Variable | Description | Required |
|----------|-------------|----------|
| `SMOOCH_APP_ID` | Smooch/Sunshine Conversations App ID | Yes |
| `SMOOCH_KEY_ID` | Smooch/Sunshine Conversations API Key ID | Yes |
| `SMOOCH_SECRET` | Smooch/Sunshine Conversations API Secret | Yes |

**Note:** All three credentials are required for security validation. Without them, the worker will process requests but skip access validation (not recommended for production).

## Project Structure

```
.
├── src/
│   └── index.js          # Main worker code
├── .dev.vars.example     # Example local environment variables
├── .gitignore           # Git ignore rules
├── package.json         # Node.js dependencies
├── wrangler.toml        # Cloudflare Worker configuration
└── README.md           # This file
```

## License

MIT
