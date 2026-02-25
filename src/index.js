/**
 * Zendesk Messaging Conversation Extension
 * Runs on Cloudflare Workers
 */

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    // Handle CORS preflight
    if (request.method === 'OPTIONS') {
      return handleCORS();
    }

    // Route handlers - handle both GET and POST
    if (url.pathname === '/pull') {
      return handlePull(request, env);
    }

    if (url.pathname === '/action') {
      return handleAction(request, env);
    }

    return new Response('Zendesk Messaging Extension.', { status: 404 });
  }
};

/**
 * Handle CORS preflight requests
 */
function handleCORS() {
  return new Response(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    }
  });
}

/**
 * Add CORS headers to response
 */
function addCORSHeaders(response) {
  const newHeaders = new Headers(response.headers);
  newHeaders.set('Access-Control-Allow-Origin', '*');
  newHeaders.set('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
  newHeaders.set('Access-Control-Allow-Headers', 'Content-Type');

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: newHeaders
  });
}

/**
 * Filter out system metadata fields that shouldn't be shown/edited
 */
function filterSystemMetadata(metadata) {
  if (!metadata || typeof metadata !== 'object') {
    return {};
  }

  const systemFields = [
    'userId',
    'user_id',
    'origin_source_integration',
    'origin_source',
    'conversationId',
    'conversation_id',
    '_note',
    'error'
  ];

  const filtered = {};
  for (const [key, value] of Object.entries(metadata)) {
    // Skip system fields
    if (systemFields.includes(key)) {
      continue;
    }
    // Skip fields that start with underscore (internal fields)
    if (key.startsWith('_')) {
      continue;
    }
    filtered[key] = value;
  }

  return filtered;
}

/**
 * Generate HTML Response for CRM Webform
 */
function generateHTMLResponse(debugLog, metadata, title, actionUrl, conversationId, userId, hideForm = false) {
  // Filter out system metadata for display and editing
  const filteredMetadata = filterSystemMetadata(metadata);
  const metadataEntries = Object.entries(filteredMetadata);
  const firstMetadataKey = metadataEntries.length > 0 ? metadataEntries[0][0] : null;
  const firstMetadataValue = metadataEntries.length > 0 ? metadataEntries[0][1] : '';

  const hasConversationId = conversationId && conversationId !== 'undefined' && conversationId !== 'null';
  const showWarning = !hasConversationId;

  const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title}</title>
  <style>
    ${hideForm ? '.tab:first-child, #form-tab { display: none !important; }' : ''}
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }
    body {
      background: white;;
      margin: 6px;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
      color: #333;
    }
    .container {
      border: 1px solid rgba(0, 33, 113, 0.55);
      border-radius: 6px;
      background: #f4f6f8;
      width: 100%;
      overflow: hidden;
    }
    h1 {
      font-size: 24px;
      margin-bottom: 20px;
      color: #2c3e50;
      padding: 24px 24px 0 24px;
    }
    h2 {
      font-size: 18px;
      margin: 20px 0 10px 0;
      color: #34495e;
    }

    /* Tabs */
    .tabs {
      display: flex;
      border-bottom: 2px solid #e9ecef;
    }
    .tab {
      flex: 1;
      padding: 14px 20px;
      background: transparent;
      border: none;
      cursor: pointer;
      font-size: 15px;
      font-weight: 500;
      color: #6c757d;
      transition: all 0.2s ease-in-out;
      border-bottom: 3px solid transparent;
      margin-bottom: -2px;
    }
    .tab:hover {
      color: #495057;
      background: #e9ecef;
    }
    .tab.active {
      color: #007bff;
      border-bottom-color: #007bff;
    }

    /* Tab content */
    .tab-content {
      display: none;
      padding: 24px;
    }
    .tab-content.active {
      display: block;
    }

    .warning {
      background: #fff3cd;
      color: #856404;
      padding: 12px;
      border-radius: 4px;
      border-left: 3px solid #ffc107;
      margin-bottom: 20px;
    }
    .warning strong {
      display: block;
      margin-bottom: 8px;
    }
    .warning code {
      background: #fff;
      padding: 2px 6px;
      border-radius: 3px;
      font-family: 'Courier New', monospace;
      font-size: 13px;
    }
    .debug {
      background: #f8f9fa;
      padding: 12px;
      border-radius: 4px;
      font-family: 'Courier New', monospace;
      font-size: 11px;
      margin-bottom: 20px;
      white-space: pre-wrap;
      word-wrap: break-word;
      border-left: 3px solid #007bff;
      max-height: 400px;
      overflow-y: auto;
    }
    .metadata {
      background: #f8f9fa;
      padding: 12px;
      border-radius: 4px;
      font-family: 'Courier New', monospace;
      font-size: 12px;
      margin-bottom: 20px;
      white-space: pre-wrap;
      border-left: 3px solid #28a745;
      max-height: 300px;
      overflow-y: auto;
    }
    .form-group {
      margin-bottom: 16px;
    }
    label {
      display: block;
      margin-bottom: 6px;
      font-weight: 500;
      color: #495057;
    }
    input[type="text"] {
      width: 100%;
      padding: 10px 12px;
      border: 1px solid #ced4da;
      border-radius: 4px;
      font-size: 14px;
      transition: border-color 0.15s ease-in-out;
    }
    input[type="text"]:focus {
      outline: none;
      border-color: #80bdff;
      box-shadow: 0 0 0 0.2rem rgba(0,123,255,.25);
    }
    button {
      background: #007bff;
      color: white;
      border: none;
      padding: 12px 24px;
      border-radius: 4px;
      font-size: 16px;
      font-weight: 500;
      cursor: pointer;
      width: 100%;
      transition: background 0.15s ease-in-out;
    }
    button:hover {
      background: #0056b3;
    }
    button:active {
      background: #004085;
    }
    button:disabled {
      background: #6c757d;
      cursor: not-allowed;
    }
    .divider {
      height: 1px;
      background: #e9ecef;
      margin: 20px 0;
    }
    .success {
      background: #d4edda;
      color: #155724;
      padding: 12px;
      border-radius: 4px;
      border-left: 3px solid #28a745;
      margin-bottom: 20px;
    }
    .error {
      background: #f8d7da;
      color: #721c24;
      padding: 12px;
      border-radius: 4px;
      border-left: 3px solid #dc3545;
      margin-bottom: 20px;
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="tabs">
      <button class="tab ${hideForm ? '' : 'active'}" onclick="switchTab(event, 'form-tab')">Form</button>
      <button class="tab ${hideForm ? 'active' : ''}" onclick="switchTab(event, 'logs-tab')">Logs</button>
    </div>

    <!-- Form Tab -->
    <div id="form-tab" class="tab-content ${hideForm ? '' : 'active'}">
      ${showWarning ? `
      <div class="warning">
        <strong>⚠️ Configuration Required</strong>
        <p>The <strong>conversationId</strong> parameter is missing. To enable metadata operations, update your webview URL in the dialogue builder:</p>
        <p style="margin-top: 8px;">
          <code>${actionUrl}/pull?userId={{user.id}}&conversationId={{conversation.id}}</code>
        </p>
        <p style="margin-top: 8px; font-size: 13px;">The form below will work for testing but won't save metadata without a valid conversationId.</p>
      </div>
      ` : ''}

      <form id="metadataForm" method="POST" action="${actionUrl}/action">
        <input type="hidden" name="conversationId" value="${conversationId || ''}">
        <input type="hidden" name="userId" value="${userId || ''}">

        <h2>Add New Metadata</h2>

        <div class="form-group">
          <label for="color">Color</label>
          <input type="text" id="color" name="color" placeholder="Enter a color...">
        </div>

        <div class="form-group">
          <label for="movie">Movie</label>
          <input type="text" id="movie" name="movie" placeholder="Enter a movie name...">
        </div>

        ${firstMetadataKey ? `
        <div class="divider"></div>
        <h2>Edit Existing Metadata</h2>
        <p>For demo purposes this takes the first metadata key available</p>

        <div class="form-group">
          <label for="edit_${firstMetadataKey}">Edit ${firstMetadataKey}</label>
          <input type="text" id="edit_${firstMetadataKey}" name="edit_${firstMetadataKey}" value="${String(firstMetadataValue).replace(/"/g, '&quot;')}" placeholder="Update this value...">
        </div>
        ` : ''}

        <button type="submit" ${showWarning ? 'disabled title="conversationId required"' : ''}>
          ${showWarning ? '⚠️ Submit (Disabled - No conversationId)' : 'Submit'}
        </button>
      </form>

      <div id="message" style="margin-top: 20px;"></div>
    </div>

    <!-- Logs Tab -->
    <div id="logs-tab" class="tab-content ${hideForm ? 'active' : ''}">
      ${hideForm ? '<div class="error"><strong>Access Denied</strong><p>You do not have permission to access this conversation. Check the debug log below for details.</p></div>' : ''}
      <h2>Debug Log</h2>
      <div class="debug">
${debugLog.join('\n')}
      </div>
      
      <h2>Raw Metadata (All Fields)</h2>
      <div class="metadata">
${JSON.stringify(metadata, null, 2)}
      </div>
    </div>
  </div>

  <script>
    function switchTab(event, tabId) {
      // Hide all tab contents
      const contents = document.querySelectorAll('.tab-content');
      contents.forEach(content => content.classList.remove('active'));

      // Deactivate all tabs
      const tabs = document.querySelectorAll('.tab');
      tabs.forEach(tab => tab.classList.remove('active'));

      // Show selected tab content
      document.getElementById(tabId).classList.add('active');

      // Activate clicked tab
      event.currentTarget.classList.add('active');
    }

    document.getElementById('metadataForm').addEventListener('submit', async function(e) {
      e.preventDefault();

      const formData = new FormData(e.target);
      const data = Object.fromEntries(formData.entries());

      const messageEl = document.getElementById('message');
      messageEl.innerHTML = '<div style="text-align: center; padding: 20px;">Submitting...</div>';

      try {
        const response = await fetch(e.target.action, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(data)
        });

        let result;
        try {
          result = await response.json();
        } catch (parseError) {
          result = { error: 'Invalid response from server' };
        }

        if (response.ok && result.success) {
          messageEl.innerHTML = '<div class="success">✅ ' + (result.message || 'Metadata updated successfully!') + '</div>';
          setTimeout(() => {
            window.location.reload();
          }, 1500);
        } else {
          const errorMsg = result.error || 'Unknown error occurred';
          messageEl.innerHTML = '<div class="error">❌ Failed to update: ' + errorMsg + '</div>';

          // Log debug info to console
          if (result.debugLog) {
            console.log('Debug log:', result.debugLog);
          }
        }
      } catch (error) {
        messageEl.innerHTML = '<div class="error">❌ Network error: ' + error.message + '</div>';
      }
    });
  </script>
</body>
</html>
  `;

  return addCORSHeaders(new Response(html, {
    status: 200,
    headers: { 'Content-Type': 'text/html; charset=utf-8' }
  }));
}

/**
 * Handle /pull endpoint - Initial load of the extension
 */
async function handlePull(request, env) {
  const debugLog = [];
  let payload = {};
  const url = new URL(request.url);

  // Extract userId and conversationId from query parameters first (for GET) or will get from payload later (for POST)
  let userId = url.searchParams.get('userId');
  let conversationId = url.searchParams.get('conversationId');

  try {
    debugLog.push('=== STEP 1: Security Validation ===');

    debugLog.push('userId: ' + (userId || 'MISSING'));
    debugLog.push('conversationId: ' + (conversationId || 'MISSING'));

    debugLog.push('\n=== STEP 2: Parsing Request ===');
    debugLog.push('Request Method: ' + request.method);
    debugLog.push('Request URL: ' + request.url);
    debugLog.push('Content-Type: ' + (request.headers.get('content-type') || 'not set'));

    // Handle both GET (with query params) and POST (with JSON body)
    if (request.method === 'GET') {
      debugLog.push('GET request detected - checking query parameters');
      payload = Object.fromEntries(url.searchParams);
      debugLog.push('Query params: ' + JSON.stringify(payload, null, 2));

      // For GET requests, we might need to generate an instanceId
      if (!payload.instanceId) {
        payload.instanceId = 'instance-' + Date.now();
        debugLog.push('Generated instanceId: ' + payload.instanceId);
      }
    } else {
      debugLog.push('POST request detected - parsing JSON body');
      const bodyText = await request.text();
      debugLog.push('Raw body length: ' + bodyText.length);
      debugLog.push('Raw body: ' + bodyText);

      if (bodyText) {
        payload = JSON.parse(bodyText);
        debugLog.push('✓ Payload parsed successfully');
        debugLog.push('Parsed payload: ' + JSON.stringify(payload, null, 2));
      } else {
        debugLog.push('Empty body received');
        payload = { instanceId: 'instance-empty-' + Date.now() };
      }
    }

  } catch (parseError) {
    debugLog.push('✗ Failed to parse: ' + parseError.message);
    debugLog.push('Error stack: ' + parseError.stack);

    // Return HTML error page
    return generateHTMLResponse(debugLog, {}, 'Parse Error', url.origin, null, null);
  }

  try {
    debugLog.push('\n=== STEP 3: Extracting Payload Data ===');
    const { instanceId, metadata = {} } = payload;

    // Update userId and conversationId from payload if not already set from query params
    if (!userId) userId = payload.userId;
    if (!conversationId) conversationId = payload.conversationId;

    debugLog.push('Instance ID: ' + (instanceId || 'Generated'));
    debugLog.push('User ID: ' + (userId || 'NOT PROVIDED'));
    debugLog.push('Conversation ID: ' + (conversationId || 'NOT PROVIDED (OK for webform)'));
    debugLog.push('Payload metadata: ' + JSON.stringify(metadata));

    // Perform security validation if credentials are configured
    if (userId && conversationId && env.SMOOCH_APP_ID && env.SMOOCH_KEY_ID && env.SMOOCH_SECRET) {
      debugLog.push('\n=== STEP 3.1: Security Validation ===');
      debugLog.push('Validating user access via Smooch API...');

      const hasAccess = await validateUserConversationAccess(
        userId,
        conversationId,
        env.SMOOCH_APP_ID,
        env.SMOOCH_KEY_ID,
        env.SMOOCH_SECRET,
        debugLog
      );

      if (!hasAccess) {
        debugLog.push('✗ Access denied: userId not authorized for this conversation');
        return generateHTMLResponse(
          debugLog,
          { error: 'Access denied' },
          'Access Denied',
          url.origin,
          conversationId,
          userId,
          true  // hideForm parameter
        );
      }

      debugLog.push('✓ Access validated: user is participant in conversation');
    } else if (userId && conversationId) {
      debugLog.push('\n=== STEP 3.1: Security Validation ===');
      debugLog.push('⚠️ Skipping validation: Smooch credentials not configured');
    } else if (!userId || !conversationId) {
      debugLog.push('\n=== STEP 3.1: Security Validation ===');
      debugLog.push('⚠️ Skipping validation: userId or conversationId not provided');
    }

    debugLog.push('\n=== STEP 4: Checking Environment Variables ===');
    debugLog.push('SMOOCH_APP_ID present: ' + (env.SMOOCH_APP_ID ? 'YES (length: ' + env.SMOOCH_APP_ID.length + ')' : 'NO'));
    debugLog.push('SMOOCH_KEY_ID present: ' + (env.SMOOCH_KEY_ID ? 'YES (length: ' + env.SMOOCH_KEY_ID.length + ')' : 'NO'));
    debugLog.push('SMOOCH_SECRET present: ' + (env.SMOOCH_SECRET ? 'YES (length: ' + env.SMOOCH_SECRET.length + ')' : 'NO'));

    // Fetch conversation metadata from Smooch API
    let conversationMetadata = {};
    let apiError = null;

    debugLog.push('\n=== STEP 5: Fetching Conversation Metadata ===');

    if (conversationId && env.SMOOCH_APP_ID && env.SMOOCH_KEY_ID && env.SMOOCH_SECRET) {
      debugLog.push('✓ All credentials present, making API call...');
      debugLog.push('API URL: https://api.smooch.io/v2/apps/' + env.SMOOCH_APP_ID + '/conversations/' + conversationId);

      try {
        conversationMetadata = await fetchConversationMetadata(
          conversationId,
          env.SMOOCH_APP_ID,
          env.SMOOCH_KEY_ID,
          env.SMOOCH_SECRET
        );
        debugLog.push('✓ API call successful');
        debugLog.push('Metadata returned: ' + JSON.stringify(conversationMetadata, null, 2));
      } catch (apiErr) {
        apiError = apiErr;
        debugLog.push('✗ API call failed: ' + apiErr.message);
        conversationMetadata = { error: 'API call failed: ' + apiErr.message };
      }
    } else {
      const missing = [];
      if (!conversationId) missing.push('conversationId');
      if (!env.SMOOCH_APP_ID) missing.push('SMOOCH_APP_ID');
      if (!env.SMOOCH_KEY_ID) missing.push('SMOOCH_KEY_ID');
      if (!env.SMOOCH_SECRET) missing.push('SMOOCH_SECRET');

      debugLog.push('✗ Cannot make API call - missing: ' + missing.join(', '));
      conversationMetadata = { _note: 'Missing credentials: ' + missing.join(', ') };
    }

    debugLog.push('\n=== STEP 6: Processing Metadata ===');
    const metadataEntries = Object.entries(conversationMetadata || {});
    debugLog.push('Metadata entries count: ' + metadataEntries.length);

    const firstMetadataKey = metadataEntries.length > 0 ? metadataEntries[0][0] : null;
    const firstMetadataValue = metadataEntries.length > 0 ? metadataEntries[0][1] : '';

    if (firstMetadataKey) {
      debugLog.push('First metadata key: ' + firstMetadataKey + ' = ' + firstMetadataValue);
    } else {
      debugLog.push('No metadata entries found');
    }

    debugLog.push('\n=== STEP 7: Generating HTML Response ===');
    debugLog.push('Rendering HTML webform...');

    // Return HTML response
    return generateHTMLResponse(
      debugLog,
      conversationMetadata,
      'Conversation Metadata Manager',
      url.origin,
      conversationId,
      userId
    );

  } catch (error) {
    debugLog.push('\n=== ERROR ===');
    debugLog.push('Error message: ' + error.message);
    debugLog.push('Error stack: ' + error.stack);

    // Return HTML error page
    return generateHTMLResponse(debugLog, { error: error.message }, 'Error', url.origin, null, null);
  }
}

/**
 * Handle /action endpoint - Process form submission
 */
async function handleAction(request, env) {
  const debugLog = [];
  const url = new URL(request.url);

  try {
    debugLog.push('=== STEP 1: Parsing Action Payload ===');
    debugLog.push('Content-Type: ' + (request.headers.get('content-type') || 'not set'));

    let payload = {};
    const contentType = request.headers.get('content-type') || '';

    if (contentType.includes('application/json')) {
      debugLog.push('JSON content detected');
      payload = await request.json();
    } else if (contentType.includes('application/x-www-form-urlencoded') || contentType.includes('multipart/form-data')) {
      debugLog.push('Form data detected');
      const formData = await request.formData();
      payload = Object.fromEntries(formData);
    } else {
      // Try JSON first, then text
      const bodyText = await request.text();
      try {
        payload = JSON.parse(bodyText);
      } catch {
        debugLog.push('Could not parse as JSON, treating as form data');
        const params = new URLSearchParams(bodyText);
        payload = Object.fromEntries(params);
      }
    }

    debugLog.push('✓ Payload parsed');
    debugLog.push('Full payload: ' + JSON.stringify(payload, null, 2));

    debugLog.push('\n=== STEP 2: Extracting Data ===');
    const conversationId = payload.conversationId || payload.context?.conversationId;
    const userId = payload.userId || payload.context?.userId;
    const instanceId = payload.instanceId || 'action-instance';

    // For HTML form submissions, data is flat
    // For JSON API submissions, data might be in context.state
    const state = payload.context?.state || payload;

    debugLog.push('Instance ID: ' + instanceId);
    debugLog.push('User ID: ' + (userId || 'NOT PROVIDED'));
    debugLog.push('Conversation ID: ' + (conversationId || 'NOT PROVIDED'));
    debugLog.push('State/Data: ' + JSON.stringify(state, null, 2));

    // Perform security validation
    debugLog.push('\n=== STEP 2.1: Security Validation ===');

    if (!userId || !conversationId) {
      debugLog.push('✗ Missing required parameters');
      return addCORSHeaders(new Response(JSON.stringify({
        error: 'Missing required parameters: userId or conversationId',
        debugLog: debugLog
      }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      }));
    }

    if (env.SMOOCH_APP_ID && env.SMOOCH_KEY_ID && env.SMOOCH_SECRET) {
      debugLog.push('Validating user access via Smooch API...');

      const hasAccess = await validateUserConversationAccess(
        userId,
        conversationId,
        env.SMOOCH_APP_ID,
        env.SMOOCH_KEY_ID,
        env.SMOOCH_SECRET,
        debugLog
      );

      if (!hasAccess) {
        debugLog.push('✗ Access denied: userId not authorized for this conversation');
        return addCORSHeaders(new Response(JSON.stringify({
          error: 'Access denied: userId not authorized for this conversation',
          debugLog: debugLog
        }), {
          status: 403,
          headers: { 'Content-Type': 'application/json' }
        }));
      }

      debugLog.push('✓ Access validated: user is participant in conversation');
    } else {
      debugLog.push('⚠️ Skipping validation: Smooch credentials not configured');
    }

    // Extract the field values from state
    const color = state?.color || '';
    const movie = state?.movie || '';

    debugLog.push('\n=== STEP 3: Processing Form Fields ===');
    debugLog.push('Color field: ' + (color || '(empty)'));
    debugLog.push('Movie field: ' + (movie || '(empty)'));

    // Find any edit fields (prefixed with 'edit_')
    const editFields = {};
    for (const [key, value] of Object.entries(state || {})) {
      if (key.startsWith('edit_') && key !== 'conversationId' && key !== 'userId') {
        const originalKey = key.replace('edit_', '');
        editFields[originalKey] = value;
        debugLog.push('Edit field found: ' + originalKey + ' = ' + value);
      }
    }

    // Prepare metadata to update
    const metadataToUpdate = {};

    // Add new metadata
    if (color) metadataToUpdate.color = color;
    if (movie) metadataToUpdate.movie = movie;

    // Add edited metadata
    Object.assign(metadataToUpdate, editFields);

    debugLog.push('\n=== STEP 4: Metadata to Update ===');
    debugLog.push(JSON.stringify(metadataToUpdate, null, 2));

    debugLog.push('\n=== STEP 5: Updating via API ===');
    debugLog.push('SMOOCH_APP_ID present: ' + (env.SMOOCH_APP_ID ? 'YES' : 'NO'));
    debugLog.push('SMOOCH_KEY_ID present: ' + (env.SMOOCH_KEY_ID ? 'YES' : 'NO'));
    debugLog.push('SMOOCH_SECRET present: ' + (env.SMOOCH_SECRET ? 'YES' : 'NO'));

    // Check if credentials are configured
    if (!env.SMOOCH_APP_ID || !env.SMOOCH_KEY_ID || !env.SMOOCH_SECRET) {
      debugLog.push('✗ Cannot perform API operations: Smooch credentials not configured');
      return addCORSHeaders(new Response(JSON.stringify({
        error: 'Smooch API credentials not configured. Please configure SMOOCH_APP_ID, SMOOCH_KEY_ID, and SMOOCH_SECRET.',
        debugLog: debugLog
      }), {
        status: 503,
        headers: { 'Content-Type': 'application/json' }
      }));
    }

    let updateResult, updatedMetadata;

    try {
      // Update conversation metadata via Smooch API
      updateResult = await updateConversationMetadata(
        conversationId,
        metadataToUpdate,
        env.SMOOCH_APP_ID,
        env.SMOOCH_KEY_ID,
        env.SMOOCH_SECRET
      );
      debugLog.push('✓ Update API call successful');
      debugLog.push('Update result: ' + JSON.stringify(updateResult, null, 2));

      // Fetch updated metadata
      updatedMetadata = await fetchConversationMetadata(
        conversationId,
        env.SMOOCH_APP_ID,
        env.SMOOCH_KEY_ID,
        env.SMOOCH_SECRET
      );
      debugLog.push('✓ Fetch metadata successful');
      debugLog.push('Updated metadata: ' + JSON.stringify(updatedMetadata, null, 2));

      // Post a message to the conversation as the customer
      debugLog.push('\n=== STEP 6: Posting Message to Conversation ===');

      // Build summary of what was submitted with line breaks
      const submittedValues = [];
      if (color) submittedValues.push(`• Color: ${color}`);
      if (movie) submittedValues.push(`• Movie: ${movie}`);
      for (const [key, value] of Object.entries(editFields)) {
        submittedValues.push(`• ${key}: ${value}`);
      }

      const summaryMessage = submittedValues.length > 0
        ? `I submitted the form:\n\n${submittedValues.join('\n')}`
        : 'I submitted the form';

      debugLog.push('Message to post (as customer): ' + summaryMessage);

      const messageResult = await postMessageAsCustomer(
        conversationId,
        userId,
        summaryMessage,
        env.SMOOCH_APP_ID,
        env.SMOOCH_KEY_ID,
        env.SMOOCH_SECRET
      );
      debugLog.push('✓ Message posted successfully as customer');
      debugLog.push('Message result: ' + JSON.stringify(messageResult, null, 2));

    } catch (apiError) {
      debugLog.push('✗ API error: ' + apiError.message);
      throw apiError;
    }

    // Build success JSON response
    debugLog.push('\n=== SUCCESS ===');
    debugLog.push('Operation completed successfully');

    return addCORSHeaders(new Response(JSON.stringify({
      success: true,
      message: 'Metadata updated successfully',
      metadata: updatedMetadata,
      debugLog: debugLog
    }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    }));

  } catch (error) {
    debugLog.push('\n=== ERROR ===');
    debugLog.push('Error: ' + error.message);
    debugLog.push('Stack: ' + error.stack);

    // Return JSON error for AJAX requests
    return addCORSHeaders(new Response(JSON.stringify({
      error: error.message,
      debugLog: debugLog
    }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    }));
  }
}

/**
 * Validate that a userId has access to a conversation
 * Checks if the user is a participant in the conversation via Smooch API
 */
async function validateUserConversationAccess(userId, conversationId, appId, keyId, secret, debugLog = []) {
  try {
    const auth = btoa(`${keyId}:${secret}`);

    debugLog.push('Validation API URL: https://api.smooch.io/v2/apps/' + appId + '/conversations/' + conversationId + '/participants');

    const response = await fetch(
      `https://api.smooch.io/v2/apps/${appId}/conversations/${conversationId}/participants`,
      {
        method: 'GET',
        headers: {
          'Authorization': `Basic ${auth}`,
          'Content-Type': 'application/json'
        }
      }
    );

    debugLog.push('Validation API response status: ' + response.status);

    if (!response.ok) {
      const errorText = await response.text();
      debugLog.push('Validation API error: ' + errorText);
      return false; // Conversation doesn't exist or API error
    }

    const data = await response.json();
    const participants = data.participants;

    debugLog.push('Participants data received: ' + JSON.stringify({
      participantCount: participants?.length || 0
    }));

    // Check if userId is a participant in this conversation
    if (!participants || participants.length === 0) {
      debugLog.push('✗ No participants found');
      return false;
    }

    debugLog.push('Checking if userId "' + userId + '" is in participants...');
    debugLog.push('Participants: ' + JSON.stringify(participants.map(p => ({ userId: p.userId, id: p.id }))));

    const isParticipant = participants.some(
      participant => participant.userId === userId
    );

    debugLog.push('Is participant: ' + isParticipant);

    return isParticipant;
  } catch (error) {
    debugLog.push('✗ Validation error: ' + error.message);
    return false; // Fail closed on errors
  }
}

/**
 * Fetch conversation metadata from Smooch API
 */
async function fetchConversationMetadata(conversationId, appId, keyId, secret) {
  try {
    // Create Basic Auth header
    const auth = btoa(`${keyId}:${secret}`);

    const response = await fetch(
      `https://api.smooch.io/v2/apps/${appId}/conversations/${conversationId}`,
      {
        method: 'GET',
        headers: {
          'Authorization': `Basic ${auth}`,
          'Content-Type': 'application/json'
        }
      }
    );

    if (!response.ok) {
      return {};
    }

    const data = await response.json();
    return data.conversation?.metadata || {};

  } catch (error) {
    return {};
  }
}

/**
 * Update conversation metadata via Smooch API
 */
async function updateConversationMetadata(conversationId, metadata, appId, keyId, secret) {
  try {
    // Create Basic Auth header
    const auth = btoa(`${keyId}:${secret}`);

    const response = await fetch(
      `https://api.smooch.io/v2/apps/${appId}/conversations/${conversationId}`,
      {
        method: 'PATCH',
        headers: {
          'Authorization': `Basic ${auth}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          metadata
        })
      }
    );

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Failed to update metadata: ${response.status} ${errorText}`);
    }

    return await response.json();

  } catch (error) {
    throw error;
  }
}

/**
 * Post a message to the conversation as the customer
 */
async function postMessageAsCustomer(conversationId, userId, messageText, appId, keyId, secret) {
  try {
    const auth = btoa(`${keyId}:${secret}`);

    const response = await fetch(
      `https://api.smooch.io/v2/apps/${appId}/conversations/${conversationId}/messages`,
      {
        method: 'POST',
        headers: {
          'Authorization': `Basic ${auth}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          author: {
            type: 'user',
            userId: userId
          },
          content: {
            type: 'text',
            text: messageText
          }
        })
      }
    );

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Failed to post message: ${response.status} ${errorText}`);
    }

    return await response.json();

  } catch (error) {
    throw error;
  }
}
