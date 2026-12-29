# App usage widget for iPhone (Scriptable)

Shows today's time per app, turns major apps red when they cross their limit,
sends "take a break" notifications, and shows a new quote from the internet each day.

**Good to know:** iOS does not let Scriptable read Screen Time. This widget counts
only the apps you add automations for, starting from when you add them, so its
total is for those apps and not the whole phone.

## 1. Add the script
1. Install **Scriptable** from the App Store.
2. Tap **+**, paste all of `UsageWidget.js`, and name the script `UsageWidget`.
3. Edit the app names and limits (minutes) in `CONFIG` at the top.
4. Run it once, choose **Send test alert**, and allow notifications.

## 2. Add two automations for each app
In **Shortcuts → Automation → + → App**:

1. Choose the app (e.g. Instagram), tick **Is Opened** only, and select **Run Immediately**.
2. Tap Next → New Blank Automation, then add the Scriptable action **Run Script**.
3. Script: `UsageWidget`. Turn **Run In App** off (it may be under the arrow).
4. Parameter: `open Instagram`

   Newer Scriptable versions have no Parameter or Run In App. Tap the blue arrow, set
   **Input Type** to **Text**, enter `open Instagram`, and turn off **Show When Run**
   and **Open When Run**.

Then make a second one with **Is Closed** only, and the parameter `close Instagram`.

Repeat for every app. The name must match the one in `CONFIG`
(capital letters don't matter).

## 3. Add the widget
Long-press the Home Screen → **Edit → Add Widget → Scriptable** → pick a size.
Long-press the new widget → **Edit Widget** → Script: `UsageWidget`.

## If something looks wrong
- **No time showing:** run the script in Scriptable. The menu lists the last events
  received; if there are none, check the automations.
- **Numbers are a few minutes old:** iOS decides when widgets refresh. Notifications
  don't depend on this.
- **Time too high:** iOS may miss a "close", for example if you lock the phone inside
  an app. `maxSession` caps how much a single session can count.
