// AI Prompt Optimizer Background Script
// Handles context menu and text optimization

// Background script only handles context menu creation and storage

// Create context menu when extension is installed
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: "optimizeSelectedText",
    title: "✨ Optimize with AI Prompt Optimizer",
    contexts: ["selection"]
  });
});

// Handle context menu clicks
chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId === "optimizeSelectedText" && info.selectionText) {
    await handleTextOptimization(info.selectionText, tab);
  }
});

// Handle text optimization by opening popup with selected text
async function handleTextOptimization(selectedText, tab) {
  try {
    console.log('[AI Prompt Optimizer] Context menu clicked with selected text:', selectedText);
    
    // Store the selected text for the popup to use
    await chrome.storage.local.set({ 
      selectedText: selectedText,
      fromContextMenu: true,
      contextMenuTimestamp: Date.now()
    });
    
    console.log('[AI Prompt Optimizer] Stored selected text in storage');
    
    // Small delay to ensure storage is written
    setTimeout(() => {
      chrome.action.openPopup();
      console.log('[AI Prompt Optimizer] Opened popup');
    }, 100);
    
  } catch (error) {
    console.error('[AI Prompt Optimizer] Error handling text optimization:', error);
  }
}

// All processing will be handled by the popup