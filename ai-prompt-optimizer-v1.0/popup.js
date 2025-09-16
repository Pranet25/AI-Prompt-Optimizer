import { generatePrompt } from './hybrid-prompt-engine.js';

const enc = new TextEncoder();
const dec = new TextDecoder();

// Model selection will be handled in DOM ready section


// ---------- WebCrypto helpers (PBKDF2 -> AES-GCM) ----------
function randomBytes(len = 16) {
  const arr = crypto.getRandomValues(new Uint8Array(len));
  return arr;
}

async function deriveKeyFromPassphrase(passphrase, salt, iterations = 200_000) {
  const passKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(passphrase),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations,
      hash: 'SHA-256',
    },
    passKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

async function encryptWithPassphrase(plaintext, passphrase) {
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const key = await deriveKeyFromPassphrase(passphrase, salt);
  const ct = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    enc.encode(plaintext)
  );

  return {
    ciphertext: arrayBufferToBase64(ct),
    salt: arrayBufferToBase64(salt.buffer),
    iv: arrayBufferToBase64(iv.buffer),
  };
}

async function decryptWithPassphrase({ ciphertext, salt, iv }, passphrase) {
  const saltBuf = base64ToArrayBuffer(salt);
  const ivBuf = base64ToArrayBuffer(iv);
  const key = await deriveKeyFromPassphrase(passphrase, new Uint8Array(saltBuf));
  const ctBuf = base64ToArrayBuffer(ciphertext);
  const plainBuf = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: new Uint8Array(ivBuf) },
    key,
    ctBuf
  );
  return dec.decode(plainBuf);
}

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}
function base64ToArrayBuffer(base64) {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

// ---------- Defensive Gemini call ----------
async function callGeminiAPI(apiKey, promptText) {
  const url = `https://generativelanguage.googleapis.com/v1/models/gemini-2.0-flash-lite:generateContent?key=${encodeURIComponent(apiKey)}`;
  const body = {
    contents: [{ parts: [{ text: promptText }] }],
  };

  let response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch (err) {
    throw new Error('Network error when calling Gemini: ' + err.message);
  }

  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new Error(`Gemini API error ${response.status}: ${text}`);
  }

  let data;
  try {
    data = await response.json();
  } catch (err) {
    throw new Error('Invalid JSON from Gemini: ' + err.message);
  }

  try {
    const candidate = data && data.candidates && data.candidates[0];
    const part = candidate && candidate.content && candidate.content.parts && candidate.content.parts[0];
    const text = part && typeof part.text === 'string' ? part.text : null;
    if (!text) throw new Error('No text in Gemini response.');
    return text;
  } catch (err) {
    throw new Error('Unexpected Gemini response shape: ' + err.message);
  }
}

// ---------- Text Processing and Markdown Cleanup ----------
function cleanGeminiOutput(text) {
  // Remove code block markers with language specifiers
  text = text.replace(/```(?:markdown|text|html|css|javascript|js|python|java|cpp|c\+\+|sql|json|xml|yaml|yml|bash|shell|powershell|cmd|php|ruby|go|rust|swift|kotlin|scala|r|matlab|perl|lua|dart|typescript|ts|vue|react|angular|svelte|dockerfile|nginx|apache|htaccess|ini|conf|config|toml|properties|gradle|maven|makefile|cmake|dockerfile|docker-compose|k8s|kubernetes|terraform|ansible|vagrant|puppet|chef|saltstack|fabric|capistrano|jenkins|gitlab-ci|github-actions|circleci|travis|appveyor|azure-pipelines|bitbucket-pipelines|drone|concourse|tekton|argo|flux|helm|kustomize|skaffold|tilt|garden|devspace|okteto|telepresence|minikube|kind|k3s|microk8s|rancher|openshift|nomad|consul|vault|packer|vagrant|virtualbox|vmware|hyper-v|parallels|qemu|kvm|xen|lxc|lxd|podman|buildah|skopeo|cri-o|containerd|runc|kata|gvisor|firecracker|cloud-hypervisor|qemu-kvm|libvirt|virsh|virt-manager|virt-viewer|virt-install|virt-clone|virt-sysprep|virt-resize|virt-sparsify|virt-v2v|virt-p2v|ovirt|rhv|vsphere|vcenter|esxi|hyper-v|scvmm|xenserver|citrix|nutanix|simplivity|vsan|ceph|glusterfs|nfs|smb|cifs|iscsi|fc|fcoe|infiniband|roce|iwarp|nvme|nvmeof|s3|azure-blob|gcs|swift|minio|rook|longhorn|portworx|storageos|robin|mayastor|openebs|kadalu|moosefs|beegfs|lustre|gpfs|hdfs|alluxio|juicefs|seaweedfs|minio|rclone|restic|borg|duplicity|bacula|amanda|bareos|urbackup|crashplan|carbonite|backblaze|glacier|deep-archive|ia|oit|rrs|standard|reduced-redundancy|intelligent-tiering|onezone-ia|glacier-ir|glacier-da|outposts|local-zones|wavelength|snow|snowball|snowmobile|datasync|storage-gateway|efs|fsx|workdocs|workmail|workspaces|appstream|worklink|workspaces-web|nimble|workspaces-core|workspaces-application-manager|workspaces-web|workspaces-thin-client|workspaces-streaming-protocol|workspaces-client|workspaces-android|workspaces-ios|workspaces-linux|workspaces-macos|workspaces-windows|workspaces-chromeos|workspaces-fire-tv|workspaces-echo|workspaces-alexa|workspaces-cortana|workspaces-google-assistant|workspaces-siri|workspaces-bixby)\n?/gi, '');

  // Remove remaining triple backticks
  text = text.replace(/```\n?/g, '');

  // Remove any remaining language specifiers at the start of lines
  text = text.replace(/^(markdown|text|html|css|javascript|js|python|java|cpp|c\+\+|sql|json|xml|yaml|yml|bash|shell|powershell|cmd|php|ruby|go|rust|swift|kotlin|scala|r|matlab|perl|lua|dart|typescript|ts|vue|react|angular|svelte)\n/gim, '');

  return text.trim();
}

function convertMarkdownToHtml(text) {
  // Convert **bold** to <strong>
  text = text.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');

  // Convert *italic* to <em>
  text = text.replace(/\*(.*?)\*/g, '<em>$1</em>');

  // Convert `code` to <code>
  text = text.replace(/`([^`]+)`/g, '<code>$1</code>');

  // Convert ### Headers to <h3>
  text = text.replace(/^### (.*$)/gm, '<h3>$1</h3>');

  // Convert ## Headers to <h2>
  text = text.replace(/^## (.*$)/gm, '<h2>$1</h2>');

  // Convert # Headers to <h1>
  text = text.replace(/^# (.*$)/gm, '<h1>$1</h1>');

  // Convert bullet points to <ul><li>
  text = text.replace(/^[\s]*[-*+]\s+(.*)$/gm, '<li>$1</li>');
  text = text.replace(/(<li>.*<\/li>)/s, '<ul>$1</ul>');

  // Convert numbered lists
  text = text.replace(/^\d+\.\s+(.*)$/gm, '<li>$1</li>');

  // Convert line breaks to <br> (but not if already in HTML tags)
  text = text.replace(/\n(?![<\/])/g, '<br>');

  return text;
}

function getCleanTextForCopy(text) {
  // Remove all markdown formatting for clean copying
  let cleanText = text;

  // Remove code blocks
  cleanText = cleanText.replace(/```[\s\S]*?```/g, '');
  cleanText = cleanText.replace(/```/g, '');

  // Remove markdown formatting
  cleanText = cleanText.replace(/\*\*(.*?)\*\*/g, '$1'); // Bold
  cleanText = cleanText.replace(/\*(.*?)\*/g, '$1'); // Italic
  cleanText = cleanText.replace(/`([^`]+)`/g, '$1'); // Code
  cleanText = cleanText.replace(/^#{1,6}\s+/gm, ''); // Headers
  cleanText = cleanText.replace(/^[\s]*[-*+]\s+/gm, '• '); // Bullet points
  cleanText = cleanText.replace(/^\d+\.\s+/gm, ''); // Numbered lists

  return cleanText.trim();
}

// ---------- Safe rendering ----------



function showSuccessSafe(outputDiv, rawText, intent, detectionMethod, model) {
  // Hide loading spinner
  const loadingDiv = document.getElementById('loading');
  if (loadingDiv) {
    loadingDiv.style.display = 'none';
  }

  // Show output div
  outputDiv.style.display = 'block';

  // Update header with model info
  const headerText = document.getElementById('header-text');
  if (headerText) {
    headerText.innerHTML = `<strong>Intent:</strong> ${intent}<br><strong>Detection:</strong> ${detectionMethod}`;
  }

  const modelBadge = document.getElementById('model-badge');
  if (modelBadge) {
    modelBadge.textContent = model.toUpperCase();
  }

  // Process and update content
  const contentElement = document.getElementById('output-content');
  if (contentElement) {
    // Clean the raw text from Gemini
    const cleanedText = cleanGeminiOutput(rawText);

    // Convert markdown to HTML for display
    const htmlContent = convertMarkdownToHtml(cleanedText);

    // Set as HTML content for proper formatting
    contentElement.innerHTML = htmlContent;

    // Store clean text for copying
    contentElement.dataset.cleanText = getCleanTextForCopy(cleanedText);
  }

  // Setup copy button
  const copyBtn = document.getElementById('copy-btn');
  if (copyBtn) {
    copyBtn.onclick = async () => {
      try {
        // Copy the clean text without markdown formatting
        const cleanTextToCopy = contentElement.dataset.cleanText || getCleanTextForCopy(rawText);
        await navigator.clipboard.writeText(cleanTextToCopy);
        copyBtn.textContent = '✅ Copied!';
        copyBtn.classList.add('copied');
        setTimeout(() => {
          copyBtn.textContent = '📋 Copy';
          copyBtn.classList.remove('copied');
        }, 2000);
      } catch (e) {
        copyBtn.textContent = '❌ Failed';
        console.error('Copy failed:', e);
        setTimeout(() => {
          copyBtn.textContent = '📋 Copy';
        }, 2000);
      }
    };
  }

  adjustPopupSize();
}

function showLoading(outputDiv) {
  const loadingDiv = document.getElementById('loading');
  if (loadingDiv) {
    loadingDiv.style.display = 'flex';
  }
  outputDiv.style.display = 'none';
  adjustPopupSize();
}

function showError(outputDiv, message) {
  const loadingDiv = document.getElementById('loading');
  if (loadingDiv) {
    loadingDiv.style.display = 'none';
  }

  outputDiv.innerHTML = `<div class="error">${message}</div>`;
  outputDiv.style.display = 'block';
  adjustPopupSize();
}



function adjustPopupSize() {
  // Use requestAnimationFrame to ensure DOM is updated
  requestAnimationFrame(() => {
    const container = document.querySelector('.container');
    if (container) {
      const containerHeight = container.scrollHeight;
      const containerMargin = 16; // 8px margin top + 8px margin bottom
      const newHeight = containerHeight + containerMargin;

      // Set both body and html height to prevent extra space
      document.body.style.height = `${newHeight}px`;
      document.body.style.minHeight = 'auto';
      document.documentElement.style.height = `${newHeight}px`;
    }
  });
}

// ---------- Passkey generation and management ----------
function generateSecurePasskey() {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*';
  let result = '';
  for (let i = 0; i < 16; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

async function getOrCreatePasskey() {
  return new Promise((resolve) => {
    chrome.storage.local.get(['user_passkey'], (items) => {
      if (items.user_passkey) {
        resolve(items.user_passkey);
      } else {
        const newPasskey = generateSecurePasskey();
        chrome.storage.local.set({ user_passkey: newPasskey }, () => {
          resolve(newPasskey);
        });
      }
    });
  });
}

// ---------- API Key storage helpers ----------
async function saveEncryptedApiKey(apiKeyPlain, passphrase) {
  const payload = await encryptWithPassphrase(apiKeyPlain, passphrase);
  chrome.storage.local.set({
    gemini_api_key_enc: payload,
    api_key_saved: true
  }, () => {
    console.log('Encrypted API key saved.');
  });
}

async function loadDecryptedApiKey(passphrase) {
  return new Promise((resolve, reject) => {
    chrome.storage.local.get(['gemini_api_key_enc'], async (items) => {
      const encBlob = items && items.gemini_api_key_enc;
      if (!encBlob) return resolve(null);
      try {
        const apiKey = await decryptWithPassphrase(encBlob, passphrase);
        resolve(apiKey);
      } catch (err) {
        reject(new Error('Incorrect passphrase or corrupted data.'));
      }
    });
  });
}

async function checkApiKeyStatus() {
  return new Promise((resolve) => {
    chrome.storage.local.get(['api_key_saved', 'gemini_api_key_enc'], (items) => {
      resolve({
        hasApiKey: !!(items.api_key_saved && items.gemini_api_key_enc),
        encryptedData: items.gemini_api_key_enc
      });
    });
  });
}

// ---------- Passphrase Management ----------
function setupPassphraseInput(input, passphrase) {
  input.value = passphrase;
  input.type = 'password';
  input.disabled = true;
  input.classList.add('passphrase-asterisk');

  // Store the actual passphrase for toggling
  input.dataset.actualValue = passphrase;
}

// Track if we've already processed context menu text
let contextMenuProcessed = false;

// ---------- Generate Button Management ----------
function updateGenerateButton() {
  const userInput = document.getElementById('user-input');
  const generateBtn = document.getElementById('generate-btn');

  if (userInput && generateBtn) {
    const hasInput = userInput.value.trim().length > 0;
    generateBtn.disabled = !hasInput;
    generateBtn.style.opacity = hasInput ? '1' : '0.5';
  }
}

// ---------- Context Menu Text Handling ----------
async function handleContextMenuText() {
  try {
    console.log('[AI Prompt Optimizer] Checking for context menu text...');
    const storage = await chrome.storage.local.get(['selectedText', 'fromContextMenu', 'contextMenuTimestamp']);
    console.log('[AI Prompt Optimizer] Storage data:', storage);

    if (storage.fromContextMenu && storage.selectedText && !contextMenuProcessed) {
      console.log('[AI Prompt Optimizer] Found selected text from context menu:', storage.selectedText);

      // Mark as processed to prevent duplicate processing
      contextMenuProcessed = true;

      // Fill the user input with selected text
      const userInput = document.getElementById('user-input');
      if (userInput) {
        // Only fill if the input is currently empty
        if (!userInput.value.trim()) {
          userInput.value = storage.selectedText;
          userInput.focus();
          console.log('[AI Prompt Optimizer] Filled input with selected text');

          // Trigger input event to update UI
          userInput.dispatchEvent(new Event('input', { bubbles: true }));

          // Update generate button state
          updateGenerateButton();

          // Auto-trigger generation if API key is set up
          const apiKeyStatus = await checkApiKeyStatus();
          if (apiKeyStatus.hasApiKey) {
            console.log('[AI Prompt Optimizer] API key is set up, auto-generating...');
            // Small delay to ensure UI is ready
            setTimeout(() => {
              const generateBtn = document.getElementById('generate-btn');
              if (generateBtn && !generateBtn.disabled) {
                console.log('[AI Prompt Optimizer] Clicking generate button');
                generateBtn.click();
              }
            }, 500);
          } else {
            console.log('[AI Prompt Optimizer] API key not set up, waiting for user setup');
          }
        } else {
          console.log('[AI Prompt Optimizer] Input already has content, not overwriting');
        }
      } else {
        console.log('[AI Prompt Optimizer] User input element not found');
      }

      // Clear the stored text after successful processing
      setTimeout(() => {
        chrome.storage.local.remove(['selectedText', 'fromContextMenu', 'contextMenuTimestamp']);
      }, 2000);
    } else {
      console.log('[AI Prompt Optimizer] No context menu text found or already processed');
    }
  } catch (error) {
    console.error('[AI Prompt Optimizer] Error handling context menu text:', error);
  }
}

// ---------- Eye Toggle Functionality ----------
function setupEyeToggle() {
  const passphraseInput = document.getElementById('passphrase');
  const eyeToggle = document.getElementById('eye-toggle');

  if (!passphraseInput || !eyeToggle) return;

  let isVisible = false;

  eyeToggle.addEventListener('click', () => {
    isVisible = !isVisible;

    if (isVisible) {
      passphraseInput.type = 'text';
      passphraseInput.style.fontFamily = "'Inter', sans-serif";
      passphraseInput.style.letterSpacing = '-0.1px';
      eyeToggle.textContent = '🔓';
      eyeToggle.title = 'Hide passphrase';
    } else {
      passphraseInput.type = 'password';
      passphraseInput.style.fontFamily = "'Inter', monospace";
      passphraseInput.style.letterSpacing = '2px';
      eyeToggle.textContent = '🔒';
      eyeToggle.title = 'Show passphrase';
    }
  });

  // Set initial tooltip
  eyeToggle.title = 'Show passphrase';
}

// ---------- UI Management ----------
async function updateUIBasedOnApiKeyStatus() {
  const apiKeyInput = document.getElementById('api-key');
  const passphraseInput = document.getElementById('passphrase');
  const resetKeyBtn = document.getElementById('reset-key-btn');
  const passphraseStatus = document.getElementById('passphrase-status');
  const apiSection = document.getElementById('api-section');

  const status = await checkApiKeyStatus();

  if (status.hasApiKey) {
    // API key is saved, hide API key input, show only passphrase
    apiKeyInput.style.display = 'none';
    apiKeyInput.previousElementSibling.style.display = 'none'; // hide label
    resetKeyBtn.style.display = 'block';

    // Auto-fill passphrase without animation
    const passkey = await getOrCreatePasskey();
    setupPassphraseInput(passphraseInput, passkey);

    passphraseStatus.style.display = 'block';
    passphraseStatus.textContent = 'API Key encrypted and stored securely';
    passphraseStatus.className = 'status-indicator encrypted';
  } else {
    // No API key saved, show both inputs
    apiKeyInput.style.display = 'block';
    apiKeyInput.previousElementSibling.style.display = 'block';
    resetKeyBtn.style.display = 'none';
    passphraseStatus.style.display = 'none';

    // Auto-generate and fill passphrase without animation
    const passkey = await getOrCreatePasskey();
    setupPassphraseInput(passphraseInput, passkey);

    passphraseStatus.style.display = 'block';
    passphraseStatus.textContent = 'Auto-generated secure passphrase';
    passphraseStatus.className = 'status-indicator';
  }
}

// ---------- DOM Ready ----------
document.addEventListener('DOMContentLoaded', async () => {
  const apiKeyInput = document.getElementById('api-key');
  const passphraseInput = document.getElementById('passphrase');
  const userInput = document.getElementById('user-input');
  const generateBtn = document.getElementById('generate-btn');
  const resetKeyBtn = document.getElementById('reset-key-btn');
  const outputDiv = document.getElementById('output');
  const modelSelect = document.getElementById('model-select');

  // Load saved model on popup open
  chrome.storage.local.get(['target_model'], (items) => {
    if (items.target_model) {
      modelSelect.value = items.target_model;
    }
  });

  // Save model on change
  modelSelect.addEventListener('change', () => {
    chrome.storage.local.set({ target_model: modelSelect.value });
  });

  // Initialize UI based on API key status
  await updateUIBasedOnApiKeyStatus();

  // Setup eye toggle functionality
  setupEyeToggle();

  // Check if opened from context menu with selected text
  await handleContextMenuText();

  // Also check again after a short delay in case of timing issues
  setTimeout(async () => {
    await handleContextMenuText();
  }, 200);

  // And one more time after a longer delay
  setTimeout(async () => {
    await handleContextMenuText();
  }, 500);



  userInput.addEventListener('input', updateGenerateButton);
  updateGenerateButton();

  generateBtn.addEventListener('click', async () => {
    const userText = userInput.value.trim();
    const output = document.getElementById('output');
    output.style.display = 'block';
    showLoading(outputDiv);

    let apiKey;
    try {
      const passphrase = passphraseInput.value;

      if (apiKeyInput.value && apiKeyInput.style.display !== 'none') {
        // New API key being saved
        await saveEncryptedApiKey(apiKeyInput.value, passphrase);
        apiKey = apiKeyInput.value;
        // Update UI after saving
        await updateUIBasedOnApiKeyStatus();
      } else {
        // Load existing encrypted API key
        apiKey = await loadDecryptedApiKey(passphrase);
        if (!apiKey) throw new Error('Failed to unlock encrypted API key.');
      }

      const { filledPrompt, intent, model } = await generatePrompt(userText);
      const geminiReply = await callGeminiAPI(apiKey, filledPrompt);

      const detectionMethod =
        typeof use !== 'undefined' && typeof tf !== 'undefined'
          ? 'ML-based'
          : 'keyword-based';

      showSuccessSafe(outputDiv, geminiReply, intent, detectionMethod, model);
    } catch (err) {
      showError(outputDiv, 'Error: ' + err.message);
    }
  });

  resetKeyBtn.addEventListener('click', async () => {
    chrome.storage.local.remove(['gemini_api_key_enc', 'api_key_saved'], async () => {
      apiKeyInput.value = '';
      outputDiv.style.display = 'none';
      await updateUIBasedOnApiKeyStatus();
      setupEyeToggle(); // Re-setup eye toggle after reset
      updateGenerateButton();
      adjustPopupSize();
    });
  });

  // Initial size adjustment
  adjustPopupSize();
});
