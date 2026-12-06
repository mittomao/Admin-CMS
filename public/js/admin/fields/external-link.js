(function () {
  if (typeof window.updateLinkPayload !== 'function') {
    window.updateLinkPayload = function (fieldId) {
      const urlInput = document.getElementById('link-url-' + fieldId);
      const textInput = document.getElementById('link-text-' + fieldId);
      const blankCheck = document.getElementById('link-blank-' + fieldId);
      const nofollowCheck = document.getElementById('link-nofollow-' + fieldId);
      const payloadInput = document.getElementById('link-payload-' + fieldId);
      if (!payloadInput) return;

      const obj = {
        url: urlInput ? urlInput.value.trim() : '',
        text: textInput ? textInput.value.trim() : '',
        target: blankCheck && blankCheck.checked ? '_blank' : '_self',
        nofollow: Boolean(nofollowCheck && nofollowCheck.checked),
      };
      payloadInput.value = JSON.stringify(obj);
      payloadInput.dispatchEvent(new Event('input', { bubbles: true }));
      payloadInput.dispatchEvent(new Event('change', { bubbles: true }));
    };
  }
})();
