document.getElementById("setTimer").addEventListener("click", async () => {
  const seconds = parseInt(document.getElementById("timer").value, 10) || 0;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

  // Send to the page
  chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: (s) => window.postMessage({ type: "SET_TIMER", seconds: s }, "*"),
    args: [seconds]
  });
});
