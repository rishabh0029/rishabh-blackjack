# Rishabh's Blackjack

An offline blackjack game for iPhone. Play chips only: no real money, purchases, ads or data collection.

- `www/` – the game. `engine.js` holds the rules, `app.js` the interface. No build step: open `index.html` in a browser to play.
- `ios/` – the native Xcode project (Capacitor 9).
- `store/` – icon, 6.9-inch screenshots, privacy policy.
- `npm test` checks the rules; `npm run test:ui` plays the interface at five screen sizes (needs Playwright).

## Put it on the App Store without a Mac

GitHub builds the app on its own Mac (`.github/workflows/ios.yml`). You need a GitHub account, a paid Apple Developer Program account and a web browser.

1. Put this folder in a GitHub repository. Each push compiles the app, launches it on a simulated iPhone and saves a screenshot under **Actions**. Mac minutes use up a private repository's free allowance faster than Linux ones.
2. On developer.apple.com, under **Identifiers**, register the App ID `com.rishabh.blackjack`. If it is taken, choose another and change it in `capacitor.config.json` and `ios/App/App.xcodeproj/project.pbxproj` (two places).
3. In App Store Connect, create the app with that bundle ID and fill in the listing below.
4. In App Store Connect, under **Users and Access > Integrations**, create a team API key with the **Admin** role. The key file downloads only once.
5. In the GitHub repository, under **Settings > Secrets and variables > Actions**, add these. Never put them in a file or a chat.
   - `ASC_KEY_ID` – the key's ID
   - `ASC_ISSUER_ID` – the issuer ID shown above the keys
   - `ASC_KEY_P8` – the whole text of the `.p8` file
   - `APPLE_TEAM_ID` – your team ID, from the Apple Developer membership page
6. Under **Actions > iPhone app > Run workflow**, tick **upload**. Build numbers rise by themselves.
7. Install the build on an iPhone with TestFlight. Check the vibration, the sound, the area around the camera cutout, and that your chips survive closing the app mid-hand. Then submit it for review.

You also need the privacy policy and a support page online: put your support email in `store/privacy-policy.html` first.

## With a Mac

You need a Mac with Xcode 27 (or 26, accepted until April 2027), Node 24, and a paid Apple Developer Program account.

1. In this folder, run `npm install`, then `npm run ios`. Xcode opens.
2. Select the **App** target > **Signing & Capabilities** and choose your team. The bundle identifier is `com.rishabh.blackjack`. If it is taken, change it here and in `capacitor.config.json`.
3. Run it on a real iPhone. Check the vibration, the sound, the area around the camera cutout, and that your chips survive closing the app mid-hand.
4. In `store/privacy-policy.html`, put in your support email. Host that page somewhere public. You also need a public support page.
5. In App Store Connect, create the app with the same bundle identifier and fill in the listing below.
6. In Xcode choose **Any iOS Device**, then **Product > Archive > Distribute App**. Test through TestFlight, then submit.

For each later upload, raise the build number in Xcode. After changing `www/`, run `npm run sync`.

## Listing

**Name** Rishabh's Blackjack
**Subtitle** Offline 21 with a coach
**Category** Games > Card, Casino
**Keywords** `21,cards,casino,basic strategy,trainer,practice,dealer,split,double down,hand,twenty one,no ads`
**Privacy label** Data Not Collected

**Description**

> A clean, quick game of blackjack that helps you play better.
>
> Take on the dealer at a six-deck table. Hit, stand, double, split up to four hands or take insurance. Not sure? Ask for the best move. Turn on the coach and it tells you when another move was better, and your best-move rate shows how you're improving.
>
> • Plays offline
> • No ads, no purchases, no account
> • Free chips whenever you run out
> • Blackjack pays 3 to 2, and the dealer stands on every 17
> • Stats for rounds, wins, blackjacks and best moves
>
> Chips have no cash value. This game does not offer real-money gambling or a chance to win real money or prizes.

**Notes for App Review**

> Single-player blackjack with virtual chips. Chips cannot be bought, exchanged or cashed out. There are no purchases, ads, accounts or network features. Free chips are given when the player runs out.

## Before you submit

- **Age rating:** answer that simulated gambling is *frequent*, and that there is no real gambling. Expect 18+.
- **Countries:** South Korea needs a rating number (GRAC) for frequent simulated gambling, and mainland China needs a game approval number. Leave both out unless you have them.
- **Screenshots:** the ones in `store/` are rendered from the game with sample numbers in a desktop browser. Retaking them on a phone or simulator is safest.
- **Rejection risk:** Apple sometimes rejects simple card games as too similar to others (guideline 4.3) or web-based apps as too thin (4.2). The offline play, coach, vibration and stats are the points to raise.
