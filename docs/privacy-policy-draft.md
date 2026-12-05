# BigOwl privacy policy — draft for review before publication

**Effective date:** Not yet published. **Operator/contact:** To be completed before release. This draft describes the Batch 2.4 implementation and must be checked against the final packaged extension and Chrome Web Store disclosure fields.

## Data you provide

BigOwl accepts source code, an optional problem title, optional problem context and a Gemini API key that you enter. BigOwl does not automatically read LeetCode problem descriptions, submissions or code editor contents. On supported problem pages it inspects public page layout elements only to place its tab and review interface. The public problem URL may be used for future problem-specific history in Batch 3; that history is not implemented yet.

## AI processing

When you check the consent box and click **Analyze Solution**, BigOwl sends your pasted source code, optional context, selected model and generation settings directly from the extension to Google’s Gemini API. Google processes this data under its own terms and privacy practices. The API key is sent to Google in an HTTPS request header. Key validation contacts Google to list models without sending your code. Gemini usage may incur charges on your Google account. BigOwl does not operate a hosted inference server or receive copies of these requests.

## Local storage

By default the API key is kept in Chrome extension session storage and is cleared when the extension unloads or Chrome restarts. If you select **Remember API key on this device**, BigOwl keeps it in Chrome extension local storage across restarts until you remove it or uninstall the extension. BigOwl does not use Chrome sync storage for keys. The selected model and output budget are stored locally as non-secret preferences. Current review results stay in the open UI's memory; persistent review history and cache are not yet implemented. The extension removes its obsolete local gateway pairing token during upgrade.

Chrome extension storage is not an encrypted credential vault. Someone with access to the device or browser profile may be able to recover a remembered key. The embedded review is sandboxed without extension storage APIs, but trusted extension pages can access extension storage. Use a dedicated Gemini-restricted key, monitor quota and revoke it with Google if you suspect exposure.

## Sharing and retention

BigOwl shares submitted code and context with Google only for the requested analysis, and sends the API key to Google for authentication. BigOwl does not sell user data, use it for advertising, or send telemetry in Batch 2.4. BigOwl itself does not retain submitted code or review history after the current UI session. Google’s retention and processing are governed by its policies; review those before sending sensitive material. Do not paste secrets or code you are not authorized to share.

You can remove the stored key in Settings. Removing a key from BigOwl does not revoke it with Google; revoke a compromised key in Google AI Studio. Uninstalling the extension removes its Chrome local storage. Future Batch 3 history controls will require an updated policy before release.

## Independent product

BigOwl is independent and not affiliated with LeetCode or Google. Contact, jurisdiction, finalized publication date and links to Google’s current privacy terms must be completed before publication.
