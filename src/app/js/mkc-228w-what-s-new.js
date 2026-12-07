
'use strict';
/* ---------------- 2.28.0 What's new ----------------
   After an update, the first time MKCinema opens on the new version it shows one calm card with what changed since the
   version this device last ran: new, improved and fixed, newest first (at most three releases, the rest are a tap away).
   It waits until the intro, the walkthrough, any open panel and the player are gone, and never shows on a first visit
   (the walkthrough covers that). Settings › More › What's new keeps the full list, with a switch to stop the card.
   Add each release at the top of RELEASES when its version goes out. */
/* 2.67.1 tv-playback */
const RELEASES = [
  { v: '3.25.2', date: '2026-12-07', items: [
    ['new', 'Cleaner phone pages', 'On phones, Discover, Live TV and Library now match the new Home: lighter sections, smaller cards, and every Library control in one row.'],
  ] },
  { v: '3.25.1', date: '2026-12-07', items: [
    ['new', 'Top or side menu', 'On TVs and computers, the menu can sit down the left side or across the top. Choose in Settings › Appearance.'],
    ['new', 'Highlighted poster turns wide', 'Stop on a poster for a moment and it opens out to its wide picture. Moving on turns it back. On TVs, in Settings › Appearance › Home.'],
    ['new', 'Updates for 4K and film series', 'The bell on phones now also tells you when a film you saved comes out in 4K, or when a new film arrives in a series you watch.'],
  ] },
  { v: '3.25.0', date: '2026-12-07', items: [
    ['new', 'New phone layout', 'On phones, sections now sit in a bar at the bottom, the banner fills the screen, and a bell shows new episodes of the series you follow.'],
  ] },
  { v: '3.24.0', date: '2026-12-07', items: [
    ['new', 'New trophies', 'Every trophy in the Social Hub now has its own medal.'],
  ] },
  { v: '3.23.0', date: '2026-12-07', items: [
    ['new', 'Browse live streams like films', 'Twitch and Kick streams now browse like films and series: rows of streams, a page for each one, and Watch opens full screen and sideways on phones. Add any row to Home with one tap, and find it all in Settings › Live streams.'],
  ] },
  { v: '3.22.0', date: '2026-12-07', items: [
    ['new', 'Party cameras stay out of the way', 'While the film plays, party cameras shrink into a corner and come back when you pause or press the remote. Drag them to any corner, or hide one person with a tap. Faces now show in full screen on phones too.'],
  ] },
  { v: '3.21.2', date: '2026-12-05', items: [
    ['new', 'Highest refresh rate', 'Phones and tablets with a 90 or 120 Hz screen can run MKCinema at their top speed: turn on Highest refresh rate in Settings › Performance. Films on phones also play at a rate that matches them (Android app 1.19.6).'],
    ['new', 'Fewer pop-ups and trackers', 'The Android, Windows, Mac and Linux apps now block known trackers, pop-ups and pages that try to send you somewhere you didn\'t choose.'],
  ] },
  { v: '3.21.0', date: '2026-12-05', items: [
    ['new', 'Card shapes', 'Rows can show posters, landscape pictures, wide pictures or cards with the title under them. Pick one for every row or for each row in Layout Studio.'],
    ['new', 'Two plain looks', 'OLED Black is pure black with plain white type, and Matinee is a clean light look for bright rooms. Pick one in Settings › Appearance.'],
    ['better', 'Lighter YouTube and Twitch', 'Sponsor, intro and outro skipping is on for YouTube videos, Twitch sound and channels switch without reloading, and TVs keep just one stream player open.'],
  ] },
  { v: '3.20.1', date: '2026-12-05', items: [
    ['new', 'Split Screen with live streams and YouTube', 'Split Screen now takes Twitch, Kick and YouTube next to films and shows, and it works in a watch party too: everyone sees the same screens.'],
  ] },
  { v: '3.20.0', date: '2026-12-05', items: [
    ['new', 'Telegram videos', 'Turn on Telegram in Settings › Home, sign in with a QR code or your phone number, and choose which of your chats show their videos. They play in MKCinema\'s own player. Your sign-in stays on your device.'],
    ['new', 'YouTube, Twitch and Kick, easier to add', 'A new row on Home and a menu item let you add YouTube, Twitch and Kick in one tap. They stay off until you add them.'],
  ] },
  { v: '3.19.1', date: '2026-12-05', items: [
    ['new', 'Watch parties for YouTube, Twitch and Kick', 'Start a watch party from any YouTube video or Twitch or Kick stream. Everyone in the party watches what the host picks, with voice and video call, chat and reactions.'],
    ['new', 'YouTube playlists and comments', 'Follow any public YouTube playlist by its link and watch it in order, read the comments next to the video, and turn on sponsor skipping right from the video.'],
    ['new', 'A new look for watch parties', 'Watch parties now match the player: People, Chat and More tabs, and new reaction pictures made for MKCinema.'],
    ['new', 'A fox on the progress bar', 'Turn on a little 3D fox that runs along the progress bar while your film plays, right where you are in the film. Turn it on in Player Settings › Themes.'],
  ] },
  { v: '3.19.0', date: '2026-12-05', items: [
    ['new', 'YouTube, Twitch and Kick on your Home', 'Choose in the welcome walkthrough or Settings › Home whether YouTube, Twitch and Kick join your films and series. All three start off. YouTube gets its own page with the channels you follow, chapters, Up next, a mini-player and optional sponsor skipping.'],
    ['new', 'Twitch and Kick live streams', 'Turn them on in Settings › Home and watch streamers right inside MKCinema in each service\'s own player. Follow anyone, bring your Twitch follows with a code, see who\'s live in Live TV › Live streams and add a Live streams row to Home, among your films and series.'],
  ] },
  { v: '3.18.0', date: '2026-12-04', items: [
    ['new', 'Your way of watching', 'Choose when a title counts as watched, mark a whole season or series watched, pick a second subtitle language, and mix random episodes from the shows on a list. Your addon subtitle stays on for the next episode, a film paused for hours carries on with a fresh link, and trailers can show subtitles.'],
  ] },
  { v: '3.17.0', date: '2026-12-04', items: [
    ['new', 'Side menu on TV and computer', 'Every section is now one press away in a menu on the left. On a TV, press Left to open it. On a computer it stays pinned, and you can shrink it to icons. Phones and tablets keep their layout.'],
  ] },
  { v: '3.16.0', date: '2026-12-04', items: [
    ['new', 'Start with your debrid key', 'New devices now ask once if you have a debrid account. Add your key (on a TV, with your phone) and what is already in your account fills Home. Sign in and every device gets it.'],
  ] },
  { v: '3.15.1', date: '2026-12-04', items: [
    ['new', 'Animal characters for every seat', 'Pick from 36 new 3D animal and creature characters for each seat, from a fox and a panda to a little dragon and a cloud. Seats that showed a person now show an animal, and your own photo still works. Empty screens show a character too.'],
  ] },
  { v: '3.14.1', date: '2026-12-04', items: [
    ['new', 'Blu-ray subtitles on TVs', 'Blu-ray, DVD and DVB picture subtitles in MKV files now show on TVs in the MKCinema player (Android app 1.19.3).'],
    ['better', 'Steadier films on TVs', 'Closing a film is more reliable on TVs, and Dolby Vision films pick a copy whose colors show correctly (Android app 1.19.3).'],
  ] },
  { v: '3.14.0', date: '2026-12-04', items: [
    ['new', 'Protected and DASH streams', 'DASH streams, and streams protected with a key your addon or playlist provides, now play in the built-in player. Channels with protection that can\'t play here now say why.'],
  ] },
  { v: '3.13.2', date: '2026-12-04', items: [
    ['new', 'Chapter names in the player', 'See the chapter\'s name as you move along the progress bar, which chapter you\'re in under the title, and the intro, recap and credits marked on the bar.'],
    ['new', 'Anime audio', 'Anime gets its own audio choice in Settings › Playback: Japanese with subtitles, the same as your audio language, or any language.'],
    ['new', 'Refresh and change addon links', 'Each addon now has Refresh, to pick up new catalogs right away, and Change address, to swap in a new link without losing its place.'],
    ['better', 'Reviews for everyone', 'Viewer reviews on film and series pages now show without setting anything up.'],
  ] },
  { v: '3.13.1', date: '2026-12-04', items: [
    ['new', 'More on every title', 'Titles from other countries show their original name under the heading, each season shows its own poster and story above its episodes, and Home adds a row of picks based on the last thing you finished.'],
    ['better', 'MKV films start sooner', 'MKV films start sooner in the MKCinema player on phones and TVs (Android app 1.19.2).'],
    ['better', 'Resume a second sooner', 'Films you resume show their first picture about a second sooner, starting just before where you stopped.'],
    ['better', 'No stretched first picture on TVs', 'On TVs, wide films take their shape before the first picture, so nothing looks stretched for a moment.'],
    ['better', 'Phone remote', 'Choose audio and subtitles, skip intros, go to the next channel, and the remote now speaks your language.'],
  ] },
  { v: '3.13.0', date: '2026-12-04', items: [
    ['new', 'Your own wallpaper', 'Put your own picture behind Home and the menus, with dim and blur so text stays easy to read. On a TV, scan a code and send it from your phone. Your pictures stay on your devices and are never stored online.'],
    ['new', 'Finer player controls', 'Set rewind apart from skip, hold for 2× or 3× speed, and pick a second audio language for when yours isn\'t there. Fake files that aren\'t videos are now kept out of your sources.'],
    ['new', 'Guide zoom', 'See 2, 3, 4 or 6 hours of your Live TV guide at once. The clock button next to Now switches it, and it\'s remembered.'],
  ] },
  { v: '3.12.4', date: '2026-12-04', items: [
    ['new', 'Player themes', 'Make the player yours: pick a theme (Shard, Pulse, Reel, Circuit, Monolith, Comet or Tide) or mix your own progress line, marker, button shape, text style and colour. Player Settings › Themes. Classic stays exactly as it was.'],
  ] },
  { v: '3.12.2', date: '2026-12-04', items: [
    ['better', 'Next episode on Android TV', 'Near the end of an episode the TV player shows Next episode with a 10 second countdown when autoplay is on: OK plays it now, Up cancels.'],
    ['better', 'Sound that just plays', 'On Android phones and tablets the MKCinema player plays in stereo, and if a film\'s sound output does not start it retries on its own.'],
    ['better', 'Steadier player on TVs', 'Opening, closing and switching films is smoother, and smaller TV boxes keep playing when memory runs low.'],
  ] },
  { v: '3.12.0', date: '2026-12-03', items: [
    ['new', 'Your cloud on every title', 'With just a debrid key, films and episodes already in your debrid account now play from their title pages, season packs included, and fill two Home rows. No addon needed for what you already have.'],
    ['better', 'Films start faster', 'Play no longer waits for the slowest source, and the first copy is checked while it loads.'],
    ['better', 'A faster Home', 'Home opens faster and keeps its rows in the same order.'],
    ['better', 'Watching together, steadier', 'When you watch with friends, the list of people stays steady and the controls are tidier on phones, computers and TVs.'],
  ] },
  { v: '3.10.1', date: '2026-12-02', items: [
    ['better', 'Split Screen and Preview wall, one press away', 'While a channel plays, both now sit on the player bar.'],
  ] },
  { v: '3.10.0', date: '2026-12-02', items: [
    ['new', 'Books and comics', 'Read EPUB, PDF and CBZ comics in Library, from your own folders or this device. Picks up where you stopped.'],
    ['new', 'Podcasts', 'Find and follow podcasts in Music. Every episode remembers where you stopped.'],
    ['new', 'Your music and audiobooks', 'Albums and audiobooks from your own folders now show up in Music, with speed and 15/30 second skips.'],
    ['new', 'Cloud folders', 'Add a WebDAV folder, Nextcloud or any cloud drive to Your files. Now in the Windows and Mac apps too.'],
    ['better', 'Your files', 'Subtitles beside a film play with it, and Fix a wrong title sets the right film or show.'],
  ] },
  { v: '3.9.0', date: '2026-12-02', items: [
    ['better', 'Find your language at a glance', 'Audio and subtitle lists show each language’s flag, with your language first and the rest A to Z.'],
  ] },
  { v: '3.8.0', date: '2026-12-02', items: [
    ['new', 'Preview wall', 'Nine channels on screen, even on a TV plan with one connection. One plays live; pick another and it goes live while the rest keep their last picture.'],
    ['new', 'Split Screen up to nine', 'On a computer or tablet, watch 6 or 9 at once. Fill with channels puts your guide in every screen.'],
    ['better', 'Your TV plan’s limit', 'Split Screen says how many channels your TV service plays at once, and explains a screen the service refused.'],
  ] },
  { v: '3.7.0', date: '2026-12-01', items: [
    ['new', 'Your TV service in every title', 'Films and episodes from your Xtream login now show in each title’s sources.'],
    ['new', 'Find a show in the guide', 'Type a name to see when it was on, is on or will be on. Watch, record or get a reminder.'],
    ['new', 'Reminders', 'Remind me on a later show brings a card with Watch when it starts.'],
    ['new', 'Record by a word', 'Every show on a channel with your words in its title records by itself.'],
    ['better', 'Live TV', 'Filter channels by country or guide, your own channel numbers, sound timing per channel, catch-up for any past hour, and extra recording time.'],
    ['better', 'Home banner on TVs', 'The Home banner now fits the screen on TVs with larger text.'],
  ] },
  { v: '3.6.0', date: '2026-12-01', items: [
    ['new', 'Add your debrid key with your phone', 'Add your debrid key by scanning a code with your phone: no typing on the TV. Find it in Settings, Debrid, or on the Nothing to watch yet screen.'],
  ] },
  { v: '3.5.6', date: '2026-12-01', items: [
    ['better', 'Better fit on phones held sideways, steadier TV remote', 'Menus, Settings, Search and the Home banner now fit a phone held sideways. On slower TVs the highlight no longer skips ahead when you press the remote quickly.'],
  ] },
  { v: '3.5.5', date: '2026-11-30', items: [
    ['better', 'Steadier TV remote and smoother swiping', 'After a row or page refreshes, the TV highlight stays on the button you were on, so OK opens what you picked. Swiping now works on the minimalist Home screen on phones and tablets.'],
  ] },
  { v: '3.5.4', date: '2026-11-30', items: [
    ['better', 'Faster, clearer Settings', 'What’s new opens instantly, more of MKCinema in your language, smarter picture framing on phones, and Screen mirroring from a computer browser. The Home banner also fits short laptop windows.'],
  ] },
  { v: '3.5.2', date: '2026-11-30', items: [
    ['better', 'Cleaner source and addon lists', 'Each source now shows its quality badges on one line, the title on the next and one line of details, in the badge order you chose in Settings › Badges. Hold a source (or press ⋯) for every detail and its actions. Addons show what they give at a glance.'],
  ] },
  { v: '3.5.1', date: '2026-11-30', items: [
    ['better', 'Live TV buttons anywhere on the TV', 'On Android TV, Google TV and Fire TV, turn on Buttons work everywhere on the TV, and your channel buttons open MKCinema on that channel from any screen. Needs Android app 1.18.1.'],
    ['new', 'FSR upscaling', 'AMD FidelityFX Super Resolution sharpens and upscales live-action films on bigger screens (Picture › Picture upscaling › FSR).'],
    ['better', 'Steadier remote on Add your streams', 'When a title has nothing to watch yet, the remote now stays on the Add streams button.'],
  ] },
  { v: '3.5.0', date: '2026-11-30', items: [
    ['new', 'Your files', 'Play films and shows from your own NAS (SMB or NFS) or a USB drive on Android, Android TV and Fire TV. MKCinema finds every film and episode, adds posters, puts your copy first in the sources and shows them in two Home rows. 4K and HDR play in MKCinema\'s own player. Needs Android app 1.18.0.'],
    ['new', 'News and channels on Home', 'Turn on a news ticker with the feeds you choose, a Headlines row, and a row of the newest videos from your YouTube channels (add them by name or bring all your subscriptions).'],
    ['new', 'More from Ambient Mode', 'Ambient Mode can now show popular films and series with their summary and rating, and play your favorite Live TV channel when you press OK, or when the TV wakes up.'],
    ['new', 'Live TV buttons', 'Put your Live TV channels on remote buttons: number and color buttons jump straight to a channel.'],
    ['new', 'Picture and sound, your way', 'An equalizer with six presets and ten bands in the player\'s Sound menu, Anime upscaling for sharper lines on big screens, and smoother gradients and Vibrance for less banding and livelier color. In the Windows and Android apps: Smooth motion and an HDR look for normal screens.'],
    ['better', 'Addon diagnostics and more source rules', 'See how fast and dependable each addon is for you. Source rules now let you set the addon order, switch off sources from one addon, prefer words, avoid video formats and limit sources per addon.'],
    ['better', 'Smaller Android updates', 'The app now downloads only the part your device needs, about half the size.'],
  ] },
  { v: '3.4.0', date: '2026-11-30', items: [
    ['new', 'True Minimalist mode', 'A calm Home screen with one big card per group: services, networks, universes, studios, decades and more. Slide left or right, pick a group, then a service or studio. Add a clock in your own style, color and size, and the weather if you like. Turn it on in Settings › Appearance.'],
    ['new', 'A simpler start', 'New devices now start with three short screens, including a choice between the usual Home screen and True Minimalist mode. Skip now sits next to Next, where you can reach it.'],
    ['new', 'Badges, your way', 'A new Badges page in Settings lets you choose which labels show on sources, in the player and on posters (4K, Dolby Vision, Atmos, 7.1, Remux, IMAX and more), arrange them, hide single ones, and pick their colors, shape and size. The player now shows what is really playing, including the audio language.'],
    ['better', 'Trailers start straight away', 'The best official trailer plays at once, in your language when there is one, and if one will not play the next one starts by itself.'],
    ['new', 'MAC portals in Live TV', 'Add your portal address and MAC address to watch your channels, guide, films and series. In the MKCinema app for Android, Android TV, Fire TV, Windows and Mac (Android 1.17.20, Windows 1.6.5, Mac 1.3.3).'],
    ['new', 'Private DNS', 'The app can look up addons, services and video hosts over encrypted DNS (Cloudflare, Quad9, Google or your own), so your internet provider can\'t read or change those lookups. Settings › Streams & addons, in the Android, Windows and Mac apps.'],
  ] },
  { v: '3.3.3', date: '2026-11-30', items: [
    ['better', 'Pictures show the people', 'On phones, title and banner pictures now center on the people in the shot instead of the empty side.'],
    ['better', 'Clock in the TV player', 'The clock on screen now shows in the TV player too, with Android TV app 1.17.19.'],
    ['better', 'Sound to a receiver on Windows', 'Dolby Atmos, TrueHD and DTS-HD can now go to your receiver untouched in the Windows app too.'],
  ] },
  { v: '3.3.2', date: '2026-11-30', items: [
    ['better', 'Steadier Home banner', 'Titles on the Home banner now change with a soft fade, and new films get a clear New badge.'],
    ['better', 'Layout Studio banners fit the new look', 'In Layout Studio, the short banner is now truly shorter, and when you turn the banner off, Home starts below the top menu.'],
    ['better', 'Clearer help when a title has nothing to watch yet', 'Instead of a quick message, a panel now says why and helps you add your streams or try again.'],
  ] },
  { v: '3.3.1', date: '2026-11-30', items: [
    ['better', 'More ratings for every title', 'The TMDB rating now shows next to IMDb and Rotten Tomatoes for everyone, with no account or key needed.'],
  ] },
  { v: '3.3.0', date: '2026-11-29', items: [
    ['new', 'A new look on every screen', 'Full-screen title pages with ratings, photos of the actors and the best stream found, a cleaner top menu, and on TVs one gold highlight that the page follows. The looks have new names: Marquee, Late Show, Front Row, Nitrate, Director\'s Cut and Cel. Your choice carries over.'],
    ['better', 'Clearer wording in every language', 'Buttons and menus now read the way video apps say them.'],
  ] },
  { v: '3.2.3', date: '2026-11-29', items: [
    ['better', 'Smoother playback', 'When a source can\'t start, MKCinema now explains why and keeps everything inside the app.'],
  ] },
  { v: '3.2.1', date: '2026-11-29', items: [
    ['better', 'Feels more like an app', 'Smoother scrolling on Home, swipe from the left edge to go back on iPhone and iPad, and no stray text highlighting, image dragging or zooming.'],
  ] },
  { v: '3.2.0', date: '2026-11-29', items: [
    ['new', 'Downloads on iPhone and iPad', 'Save films and episodes in the app and watch them with no internet. Keep MKCinema open while it downloads.'],
    ['new', 'Subtitles after a short rewind', 'With subtitles off, go back 30 seconds or less and they show until you catch up. Settings › Subtitles.'],
    ['new', 'Even loudness', 'A new sound mode raises quietly mixed films to an even level and never turns anything down.'],
    ['new', 'Top menu style', 'Floating, Tabline or Full width, in Settings › Appearance.'],
    ['new', 'Hide descriptions', 'Go in blind: hide the story on film pages, series pages, episodes or the banner.'],
    ['better', 'Title pages and links', 'Full release dates on title pages, and links that open Settings, Search, a title, Live TV or Library.'],
    ['better', 'Small improvements', 'Two-finger tap to pause on phones, stats with graphs, and the TV guide pages through channels when you hold the arrow.'],
  ] },
  { v: '3.1.0', date: '2026-11-29', items: [
    ['new', 'Sound strength', 'Clear voices and Night now have five steps. Clear voices also lifts the dialogue channel of surround sound.'],
    ['new', 'Ratings grid', 'Series pages show every episode as a coloured square by viewer score. Press one to open it.'],
    ['new', 'Your own picture', 'More › Change picture gives any film or series the poster and background you like.'],
    ['new', 'Watch from a link', 'Paste a video link in Menu or Library and it plays in MKCinema.'],
    ['better', 'Sources and subtitles', 'Each source shows its estimated bitrate, full descriptions can be switched on, and SDH subtitles can come first.'],
    ['better', 'Lists and Continue watching', 'Add titles to your Trakt and MDBList lists, and see when each episode aired.'],
  ] },
  { v: '3.0.4', date: '2026-11-29', items: [
    ['better', 'Downloads on phones', 'Download opens as its own sheet, shows progress, and tells you if a download cannot start.'],
  ] },
  { v: '3.0.1', date: '2026-11-28', items: [
    ['new', 'Highest rated, when you want it', 'Movies and Series have a Sort menu. Pick Highest rated to see the best scored titles first, overall or inside any genre and year.'],
  ] },
  { v: '3.0.0', date: '2026-11-28', items: [
    ['new', 'Pick for us', 'Can’t decide? Three questions, a coin toss, a knockout, or only what ends before a time you pick. Menu › Pick for us.'],
    ['new', 'Play a list in order', 'Library › any list › Play in order or Shuffle. Films play one after another and the list remembers where you stopped.'],
    ['new', 'The story so far', 'Back on a series after a few days? The next episode opens with a short reminder of the last one.'],
    ['new', 'Your buttons, your keys', 'Hide or move the buttons on the watch screen, and move any key to the one you like (Settings › Playback and Shortcuts).'],
    ['new', 'Headphones sound', 'A Sound mode that folds surround into your headphones, like speakers in front of you. Hold the mouse on the picture for 2× speed on computers.'],
    ['new', 'Lights cue and quick jump', 'Dim your smart lights when a film starts (Settings › Devices). Press R for a ring with every place in MKCinema.'],
    ['better', 'Series status', 'Title pages say whether a series is returning, ended or limited, with the next new episode date and award wins.'],
    ['better', 'Cleaner watch screen', 'Settings while you watch are simpler, one panel opens at a time, and your highlight colour now shows all through the watch screen.'],
  ] },
  { v: '2.99.0', date: '2026-11-28', items: [
    ['new', 'More for the whole house', 'Content filters for each seat, Settings only the main seat can change, a quick "who\'s watching?" after a break, and PINs typed with the remote\'s arrows.'],
    ['new', 'About this title', 'Title pages show dates, ages, studios and box office, plus a Ready line. Library adds History and Not watched yet.'],
    ['better', 'Smarter sources', 'Sources rank well-known release groups, can hide addon names, check a film\'s length, and stay on the copy you pick.'],
    ['new', 'Set up for this screen', 'Tunes quality, HDR and frame rate for your screen. Backups carry every seat sealed with a PIN, and you can add your own subtitle fonts.'],
    ['new', 'New in the Windows and Android apps', 'Sharp upscaling now works in both apps, and Windows PCs with an NVIDIA RTX or Intel Arc graphics card can use the card\'s AI upscaling. In the Android app you can pause and rewind live channels.'],
  ] },
  { v: '2.98.1', date: '2026-11-27', items: [
    ['new', 'Add a TV playlist from your phone', 'Scan the code on your TV, type the link or login on your phone, and it fills in on the TV.'],
    ['new', 'HDHomeRun tuners', 'In the Android and Android TV app, watch your antenna channels next to your playlists.'],
  ] },
  { v: '2.98.0', date: '2026-11-27', items: [
    ['new', 'Live TV keeps going', 'If a channel drops while you watch, MKCinema reconnects it. If it stays down, the same channel from your other playlist takes over.'],
    ['new', 'All channels in one guide', 'With two or more TV playlists, Live TV can show them as one guide. A channel both playlists have shows once, and uses whichever playlist has its TV guide.'],
    ['better', 'Split Screen knows your screen limit', 'Split Screen now keeps to the number of screens your TV service allows.'],
  ] },
  { v: '2.97.4', date: '2026-11-27', items: [
    ['new', 'Rotten Tomatoes for everyone', 'Rotten Tomatoes ratings now show on films for everyone, next to IMDb. With an MDBList key you also see the audience rating.'],
    ['better', 'Share your setup with a QR code', 'Share my setup now shows a QR code. Point a phone or iPad camera at it to add the same addons there.'],
    ['better', 'Removed addons stay removed', 'Addons you remove stay removed on every device.'],
  ] },
  { v: '2.97.3', date: '2026-11-27', items: [
    ['better', 'Trailers play again', 'Trailers play again, and Back on the TV remote takes you to the menu first.'],
  ] },
  { v: '2.97.2', date: '2026-11-27', items: [
    ['better', 'Accounts on older TV sticks', 'Sign-in and sync now work on older TV sticks.'],
  ] },
  { v: '2.97.0', date: '2026-11-27', items: [
    ['new', 'A new look for settings while you watch', 'One clean panel with Quick, Playback, Picture, Sound, More and a new Colours tab. Pick your highlight colour for the progress bar and buttons, and choose see-through, frosted or solid.'],
    ['better', 'Sizes stay on each device', 'Interface size and Text size now stay on the device where you set them.'],
  ] },
  { v: '2.96.3', date: '2026-11-27', items: [
    ['better', 'Home holds still on TVs', 'TVs: Home no longer moves rows out from under you while it finishes loading.'],
    ['better', 'Steady subtitles', 'Subtitles now stay in one place when the controls appear, and open menus always sit above them.'],
    ['better', 'Back on the film\'s page', 'When a movie ends, you\'re back on its page.'],
  ] },
  { v: '2.96.2', date: '2026-11-27', items: [
    ['better', 'A real picture on the banner', 'The featured banner only shows titles with a real picture.'],
    ['better', 'The right film, by its current name', 'Titles show their current name, and a source for another film is never offered.'],
    ['better', 'Steady highlight on TVs', 'TVs: the highlight stays in place while Home finishes loading.'],
  ] },
  { v: '2.96.1', date: '2026-11-27', items: [
    ['better', 'Steadier sign-in', 'The sign-in form appears in one piece instead of shifting as it loads.'],
    ['better', 'Smoother remote on title pages', 'The TV remote moves smoothly past the Where to watch box on film and series pages.'],
  ] },
  { v: '2.96.0', date: '2026-11-27', items: [
    ['new', 'Sports match centre', 'Sports gets a new match centre: live scores, stats, events, line-ups on a pitch, standings and match facts, a Watch button that finds the game in your own channels and TV guide, Keep score on screen, and a portrait layout for phones.'],
    ['better', 'Quicker on TVs', 'TVs: Home is ready sooner on a repeat start, the top bar appears once and stays still, and the remote moves on from text boxes.'],
  ] },
  { v: '2.95.21', date: '2026-11-26', items: [
    ['better', 'Episodes open in one step', 'Episode sources appear in one step instead of the list being drawn again while it opens.'],
  ] },
  { v: '2.95.20', date: '2026-11-26', items: [
    ['better', 'Cleaner subtitles', 'Lines that stack now share one neat rounded box, and music notes, accents and other special letters show correctly even in subtitle files that were saved wrongly.'],
    ['better', 'Home starts right under the menu', 'On phones, Home and every section now start right under the top menu.'],
    ['better', 'TV remote keeps your place', 'After you open Settings from the Menu with a TV remote, the selected item stays marked on screen.'],
  ] },
  { v: '2.95.19', date: '2026-11-26', items: [
    ['better', 'Episodes open steadier', 'The episode panel opens at its full size and the page behind it waits until it is up.'],
  ] },
  { v: '2.95.18', date: '2026-11-26', items: [
    ['better', 'Episodes open and close smoother', 'The episode panel slides in and out in one piece, and its source list appears once instead of changing as it fills.'],
  ] },
  { v: '2.95.17', date: '2026-11-26', items: [
    ['better', 'Smoother opening', 'A title page now appears in one calm step, and episodes open without the page moving behind them.'],
  ] },
  { v: '2.95.15', date: '2026-11-26', items: [
    ['better', 'Pictures that show at once', 'Posters and episode pictures now appear the moment they arrive.'],
  ] },
  { v: '2.95.13', date: '2026-11-26', items: [
    ['better', 'Smoother series pages', 'Switching seasons keeps your place and the episodes fade in, and every episode has a picture.'],
  ] },
  { v: '2.95.11', date: '2026-11-26', items: [
    ['better', 'Lighter lists', 'Long lists now look for more titles only while you scroll, which keeps the app lighter and saves battery.'],
  ] },
  { v: '2.95.10', date: '2026-11-26', items: [
    ['better', 'Back closes the film', 'Swiping Back during a film now closes it straight away.'],
  ] },
  { v: '2.95.9', date: '2026-11-26', items: [
    ['better', 'Simpler subtitle settings', 'Settings › Subtitles now shows just the few choices most people use. Everything else is still there under More choices.'],
    ['better', 'Subtitles that line up by themselves', 'Auto-sync now listens for the dialogue when films play in MKCinema on Android phones and Windows, in app 1.17.15 and 1.6.2.'],
  ] },
  { v: '2.95.8', date: '2026-11-26', items: [
    ['better', 'Lists keep going', 'Reach the bottom of any list, grid or guide and the next titles appear by themselves. No more Load more button, on phones, computers and TVs.'],
    ['better', 'Softer subtitles', 'Subtitles now sit in a soft rounded box in a clean modern font, and italic lines stay upright and easy to read.'],
    ['better', 'Pictures behind the clock', 'Pictures now scroll up behind the clock on phones.'],
  ] },
  { v: '2.95.7', date: '2026-11-25', items: [
    ['better', 'Subtitle styles everywhere', 'Your subtitle Style, colour, background, outline and shadow now show when films play in MKCinema on Android phones, Windows and TVs, and changes apply straight away while you watch.'],
    ['better', 'Smoother starts and finishes', 'The title fades into the film, and closing a film fades back to its page without a jump.'],
    ['better', 'Phones use the whole screen', 'On Android phones the app now reaches right up to the camera and under the system bars, in app 1.17.13.'],
  ] },
  { v: '2.95.6', date: '2026-11-25', items: [
    ['better', 'Steadier streams', 'Next episode and Continue watching keep the same copy you were watching. Sources show again sooner after an addon\'s busy moment. Lighter memory use on TV sticks.'],
  ] },
  { v: '2.95.5', date: '2026-11-25', items: [
    ['better', 'Smarter choice of how to watch', 'The first time you open MKCinema, more phones are now told to watch right inside MKCinema, the best fit for them.'],
  ] },
  { v: '2.95.4', date: '2026-11-25', items: [
    ['better', 'Tidier everywhere', 'Clearer words in every language, a top menu that fits on TVs and tablets, and tidier player buttons on phones.'],
  ] },
  { v: '2.95.3', date: '2026-11-25', items: [
    ['better', 'Quicker back on TVs', 'Backing out of a film is much quicker on TVs: the title page shows at once.'],
  ] },
  { v: '2.95.2', date: '2026-11-25', items: [
    ['better', 'Smoother Sources on TVs', 'The remote moves one source at a time in a title\'s Streams list and the player\'s Sources panel, and switching to another source mid-film is quicker and steadier.'],
  ] },
  { v: '2.95.1', date: '2026-11-25', items: [
    ['new', 'Your language from the start', 'The first time you open MKCinema, pick your language from 48, each shown with its flag and its own name. Your device\'s language is already chosen, so one tap on Continue is enough. It works with touch, a mouse or a TV remote, signed in or not, and the create-account card has a Language button too.'],
  ] },
  { v: '2.95.0', date: '2026-11-25', items: [
    ['new', 'Four more languages', 'MKCinema now speaks 48 languages, adding Afrikaans, isiZulu, isiXhosa and Hrvatski. Pick one in Settings › Appearance › Language.'],
  ] },
  { v: '2.94.4', date: '2026-11-25', items: [
    ['better', 'Smoother playback', 'Keyboard shortcuts keep working while a film plays, subtitles stay in step and show the right letters from older subtitle files, Try next source keeps to your audio language, Stremio import shows what came over, offline addons answer sooner and long binges use less memory.'],
  ] },
  { v: '2.94.3', date: '2026-11-24', items: [
    ['better', 'Full screen on iPad and iPhone home-screen app', 'In the home-screen app on iPad and iPhone, Full screen now hides the clock and battery bar.'],
  ] },
  { v: '2.94.2', date: '2026-11-24', items: [
    ['better', 'Smoother on older Fire TV Sticks', 'Rows and pages move in one quick step instead of gliding, so the remote feels faster.'],
  ] },
  { v: '2.94.1', date: '2026-11-24', items: [
    ['better', 'Smoother skipping and a better TV search', 'Skip ahead several times in a row and the film goes straight there. Fill, Crop bars and zoom now work on TVs (Android app 1.17.12), Largest and Smallest sort sources in the player, and on TVs Down or Done takes you to the search results.'],
  ] },
  { v: '2.94.0', date: '2026-11-24', items: [
    ['new', 'Continue watching on your TV\'s home screen', 'On Android TV, Google TV and home screens like Projectivy, MKCinema\'s Continue watching row now plays the film or episode from where you stopped when you pick it, and keeps in step with the app. Needs the Android app 1.17.11.'],
  ] },
  { v: '2.93.9', date: '2026-11-24', items: [
    ['better', 'Subtitles under the picture', 'Subtitles now sit centred in the black bar under the picture, out of the way of the film, or just above the bottom edge when there is no bar.'],
    ['better', 'Clear top menu', 'The top menu on phones and iPad is now solid and sharp, with no blur behind it.'],
    ['better', 'Trailers on iPad close cleanly', 'On iPad, closing a trailer now leaves full screen right away.'],
  ] },
  { v: '2.93.8', date: '2026-11-23', items: [
    ['better', 'Full screen on iPad', 'On iPad, films now open full screen so the clock and battery bar stay out of the picture.'],
    ['better', 'Steadier film start on iPhone and iPad', 'Choosing a different copy while one is still being checked now always plays the one you picked.'],
  ] },
  { v: '2.93.7', date: '2026-11-23', items: [
    ['better', 'Subtitles that fit the picture', 'Subtitles now sit inside the picture, centred just above its bottom edge, and their size follows the picture on every screen. Settings › Subtitles opens with simple Size, Style and Position choices and a live preview; every other option is under More choices.'],
    ['new', 'iPad menu bar', 'iPad gets the Search, Miko and Menu bar from phones, with Miko in the middle. Top 10 numbers and filter boxes now look right on iPhone and iPad.'],
    ['better', 'Picture in picture', 'Picture in picture uses Apple\'s own mode on iPhone and iPad, and only shows where your device supports it.'],
    ['better', 'Faster start on iPhone and iPad', 'Films start faster on iPhone and iPad: MKCinema checks several copies at once and starts the first one that plays.'],
  ] },
  { v: '2.93.6', date: '2026-11-23', items: [
    ['better', 'Steadier player', 'Audio & subtitles stays closed until you open it, and brightness and volume swipes on phones move smoothly.'],
  ] },
  { v: '2.93.5', date: '2026-11-23', items: [
    ['better', 'Smoother phone playback', 'Films turn sideways and back cleanly on phones, and Audio & subtitles fits a phone held sideways.'],
  ] },
  { v: '2.93.4', date: '2026-11-23', items: [
    ['better', 'Smoother start', 'Home appears once, already in place, instead of shifting while it loads.'],
  ] },
  { v: '2.93.3', date: '2026-11-23', items: [
    ['better', 'Smoother menus', 'Opening Menu or Search on a phone now tidies away the More list.'],
    ['better', 'Clearer title pages', 'The list of sources now fades out at the bottom with a clear break before More like this, and an arrow on phones and tablets shows there are more titles to swipe through.'],
  ] },
  { v: '2.93.2', date: '2026-11-23', items: [
    ['fixed', 'App updates that won\'t start', 'If an app update can\'t start downloading, MKCinema offers a one-tap install from the browser.'],
  ] },
  { v: '2.93.1', date: '2026-11-23', items: [
    ['new', 'Claude and ChatGPT', 'Ask Claude or ChatGPT for something to watch and it opens or plays it on your TV. Turn it on in Settings › Devices and add the link shown there as a connector. It only looks titles up and sends them: it never sees your account or what you watch.'],
  ] },
  { v: '2.93.0', date: '2026-11-23', items: [
    ['better', 'Simpler MKCinema player', 'The MKCinema player has fewer buttons, and Settings opens as one short card with speed, picture, screen and sleep timer. Everything else is one tap away in All settings.'],
    ['new', 'Parent notes', 'Title pages show the age rating where you live and what rating boards warn about, like violence, scary scenes or strong language. Settings › Home turns it off.'],
    ['new', '13 more languages', 'MKCinema now speaks 44 languages, adding Nederlands, Українська, Română, Ελληνικά, Čeština, Magyar, Svenska, עברית, Bahasa Melayu, नेपाली, မြန်မာ, አማርኛ and Oʻzbekcha. Pick one in Settings › Appearance › Language.'],
    ['new', 'Ask a grown-up', 'On a kids seat, Search shows how many more titles need a grown-up. After the grown-up PIN, they can allow any of them for that seat, and take them back in Settings › Seats.'],
    ['better', 'Clearer source picks', 'The Best match source now also says when it is in your audio language, from your own server, from your first-choice addon or like the source you picked last time.'],
    ['better', 'New Top 10 numbers', 'Top 10 numbers get a new look: metal edges in gold, platinum and bronze, and a soft glow in your colour that moves on computers and phones. It stays still on TVs, Snappy mode and Low graphics.'],
  ] },
  { v: '2.92.1', date: '2026-11-23', items: [
    ['better', 'Smoother film start', 'Films open more smoothly: only the title shows while the film gets ready, and fewer notes pop up as it starts.'],
  ] },
  { v: '2.92.0', date: '2026-11-23', items: [
    ['new', 'New MKCinema player', 'The MKCinema player has a new look: the screen tools sit together at the top, the title and finish time at the bottom, and everything you use while watching in one bar. Picture in picture shows only the film, and swiping back on a phone closes the film and returns you where you were.'],
  ] },
  { v: '2.91.10', date: '2026-11-23', items: [
    ['better', 'Cleaner phone pages', 'Section pages on phones start with what matters, without a repeated title and explainer. Videos open full screen and sideways on phones and tablets, Live TV no longer jumps as it loads, and X-Ray when paused is now off unless you turn it on.'],
    ['better', 'Smoother title logos', 'Title logos now rise in once, smoothly.'],
  ] },
  { v: '2.91.9', date: '2026-11-23', items: [
    ['better', 'Smooth title pages', 'Movie and show pages open smoothly: the picture, title and details now fade in together instead of filling in piece by piece.'],
  ] },
  { v: '2.91.8', date: '2026-11-22', items: [
    ['better', 'MKCinema player on TVs', 'TVs play every film in the MKCinema player again, with instant remote response.'],
  ] },
  { v: '2.91.7', date: '2026-11-22', items: [
    ['better', 'Next episode, every time', 'Next episode always goes straight to the next episode, even on TVs that are short of memory.'],
    ['better', 'Smoother playback', 'Smoother playback on TVs, and the player controls now tuck away on their own once a film starts.'],
  ] },
  { v: '2.91.6', date: '2026-11-22', items: [
    ['better', 'Smoother TV remote', 'Back closes the Menu, returns you to the exact tile you opened on Home, and the remote\'s Menu button opens MKCinema\'s Menu.'],
    ['better', 'MKCinema player on TVs', 'TVs now play every film in the MKCinema player itself, with the same controls, watch parties and remote as everywhere else, and the TV\'s hardware decoding underneath.'],
  ] },
  { v: '2.91.5', date: '2026-11-22', items: [
    ['better', 'Filters stay put', 'Pick 4K, HDR or any source filter with the remote and you stay right on the filters instead of jumping back to the top.'],
  ] },
  { v: '2.91.4', date: '2026-11-22', items: [
    ['better', 'Kids seats, made for kids', 'Kids seats get their own Top 10, a banner and Animation, Family and Animated series rows, and only show titles rated for their age.'],
    ['better', 'Full screen on big TVs', 'On 4K TVs and sticks, MKCinema now fills the whole screen edge to edge.'],
    ['better', 'App updates download once', 'If you close the app before installing, it picks up where it left off.'],
  ] },
  { v: '2.91.3', date: '2026-11-22', items: [
    ['better', 'Quicker app updates', 'When an update is ready, Android\'s install screen opens right away. One tap and you\'re done.'],
    ['better', 'Phone menu at a glance', 'On phones the Menu now shows everything at once, with no scrolling.'],
    ['better', 'Anime look in Theme', 'Anime look now lives in Settings › Appearance › Theme, next to your colours, and its section titles read cleaner.'],
  ] },
  { v: '2.91.2', date: '2026-11-22', items: [
    ['better', 'Smoother app updates', 'If an update can\'t finish, MKCinema says why and offers a one-tap install from the browser.'],
  ] },
  { v: '2.91.1', date: '2026-11-22', items: [
    ['better', 'Smoother TV and series browsing', 'After watching, the title page moves on to your next episode and the TV remote lands back on the poster you opened.'],
  ] },
  { v: '2.91.0', date: '2026-11-22', items: [
    ['new', 'More ways to browse', 'Nine new rows on Home: Studios, Animation studios, Film collections, TV universes, Decades, Genres, Based on, Animated series and Animation for grown-ups. Each tile shows the studio or title logo over a picture. Hide any row in Settings › Home, or single tiles with the row’s Choose button.'],
  ] },
  { v: '2.90.4', date: '2026-11-22', items: [
    ['better', 'Smoother menus', 'The Menu opens instantly on TVs, tablets and computers.'],
  ] },
  { v: '2.90.3', date: '2026-11-22', items: [
    ['better', 'App updates you can see', 'The Android and TV apps now show the download as it happens, with an Install button as soon as the update is ready.'],
  ] },
  { v: '2.90.2', date: '2026-11-22', items: [
    ['better', 'Cleaner phone screens', 'On phones Miko sits in a raised circle on the bottom bar, Settings fills the screen and opens without the bar flashing, and the Top 10 and Library filters line up neatly.'],
  ] },
  { v: '2.90.1', date: '2026-11-22', items: [
    ['better', 'Smoother phone menus', 'Changing sections on phones now glides with no jumping, the bars are slightly see-through, and Miko sits in the middle of the bottom bar.'],
    ['new', 'Subtitle styles', 'Settings › Subtitles has ready-made styles: Streaming (clean white letters with a soft shadow) and TV captions (white letters on a black box), plus four new fonts.'],
  ] },
  { v: '2.90.0', date: '2026-11-22', items: [
    ['new', 'New phone menus', 'On phones, the sections sit in one bar at the top and Search and Menu sit in a bar at the bottom. Tap the small tab above it, or swipe, to tuck the bar away and bring it back.'],
  ] },
  { v: '2.89.1', date: '2026-11-21', items: [
    ['better', 'Your audio language comes first', 'When a source has several languages and this device can’t pick the track inside it, MKCinema plays a copy in your language instead, and the Audio panel switches to one in a tap.'],
  ] },
  { v: '2.89.0', date: '2026-11-21', items: [
    ['new', 'Home appears at once on TVs', 'When you open MKCinema on a TV or Fire TV stick, Home is drawn straight away as you last saw it, then the fresh rows take over a moment later. No more waiting on a blank screen.'],
    ['new', '4K first where your device plays it', 'Smart Play now starts with 4K in the MKCinema player when your device plays 4K smoothly, and always in the Windows and Android apps\' own player. Other devices still start with 1080p, so films keep starting on the first try.'],
    ['new', 'Track what you watch on MDBList', 'Add your MDBList key in Settings and turn tracking on: playback is scrobbled and your watched history syncs both ways.'],
    ['new', 'Subtitle background in any colour', 'Subtitles can have a background in any colour, such as white words on a solid black box.'],
  ] },
  { v: '2.88.1', date: '2026-11-21', items: [
    ['better', 'Quicker start', 'While the app starts it no longer re-measures the whole page over and over, so Home is ready to use sooner. The difference is biggest on TVs, Fire TV sticks and older phones.'],
  ] },
  { v: '2.88.0', date: '2026-11-21', items: [
    ['new', 'Spotlight Home', 'A new choice under Settings › Home › What the featured banner shows: The poster I highlight. On TVs and computers the banner stays at the top of Home and shows whichever poster you are on, with Play, Trailer and Details one press up.'],
  ] },
  { v: '2.87.2', date: '2026-11-21', items: [
    ['better', 'Faster on TVs', 'Snappy mode is now on for every TV, and network and channel logos are drawn flat on TVs, so each press of the remote has far less to redraw. Turn Snappy mode off in Settings › Performance if you prefer the full effects.'],
    ['fix', 'Remote reaches Peak Cinema', 'Pressing Down on Home now stops on the Peak Cinema button instead of jumping past it.'],
    ['new', 'Choose the featured banner', 'The big banner on Home can show films, series, or your own watchlist and what you\'re watching. Settings › Home.'],
  ] },
  { v: '2.87.1', date: '2026-11-21', items: [
    ['new', 'Live TV remembers each channel', 'The audio language and subtitles you choose on a channel are there the next time you tune in.'],
    ['new', 'Record new episodes only', 'Repeats of a show are skipped when the guide marks them. A New only switch for each show in Live TV › Recordings.'],
    ['new', 'First-choice addon', 'Pick one addon and its sources are tried first for everything. Settings › Streams & addons.'],
    ['new', 'Calendar by week or month', 'The Calendar now has List, Week and Month views.'],
    ['fix', 'Recordings', 'Cancelling one planned recording no longer removes others planned at the same moment.'],
  ] },
  { v: '2.87.0', date: '2026-11-21', items: [
    ['new', 'Snappy mode', 'The fastest MKCinema, on any device. Every feature stays, but nothing animates, glass and shadows are drawn flat and rows start shorter, so every press answers at once. It turns on by itself on Fire TV Sticks. Settings › Performance.'],
    ['fix', 'Very large films play through', '4K remux films and other very large files no longer stall a few seconds in or close the player, and skipping ahead in them lands where you asked.'],
    ['new', 'Poster glow', 'A soft glow around the film or series you point at or reach with the remote. Pick its colour, take it from each film, or choose your own. Settings › Appearance › Posters.'],
    ['new', 'Stream badges', 'Sources now show the edition, release type, the service a web release came from, 10-bit and 60 fps, audio languages and subtitles, and warn about camera copies and upscaled video. Nine badge styles, with a switch for each group of labels.'],
    ['new', 'Rewind a little on resume', 'Picks up a few seconds before where you stopped, so you catch the last line again.'],
    ['new', 'When it ends', 'The player shows the time the film or episode will finish.'],
    ['better', 'Placeholder clips are skipped', 'A source that turns out to be a short "file removed" clip moves on to the next source by itself.'],
    ['better', 'Subtitles', 'Softer subtitles on HDR films, an outline colour, and Thin, Thick or Glow outlines.'],
    ['new', 'Warm screen', 'An orange tint for late nights. Settings › Playback.'],
    ['new', 'Search and sort episodes', 'On a series page: first to last, newest first, highest rated or unwatched first.'],
    ['new', 'Family night row', 'Popular films for the whole family on Home.'],
    ['better', 'Home your way', 'Continue watching can open the title page instead of playing, and films you have watched can be dimmed or hidden in Home rows.'],
    ['new', 'Live TV', 'Rename a channel or change its logo, tidy channel names, schedule a recording by time, a clock on screen, and a backup channel takes over when one won\'t play.'],
    ['fix', 'Small phones', 'The Library filter and the Music buttons each stay on one line.'],
  ] },
  { v: '2.86.2', date: '2026-11-21', items: [
    ['fix', 'Next episode on TVs', 'Pressing Next episode or reaching the end of an episode now plays the next one, and the TV layout keeps its proper size.'],
  ] },
  { v: '2.86.1', date: '2026-11-21', items: [
    ['new', 'Watch party tools', 'Tap the picture to point and drag to draw, and everyone sees it. The host can count 3-2-1 so the film starts for everyone at once, and add a 4-digit PIN to a party.'],
    ['new', 'Make it yours', 'Your own font and background picture, six film page styles, five progress bar styles and a big Play button while paused. Look files can be saved, opened on another screen or sent to a friend.'],
    ['new', 'Award winners', 'Oscars, Cannes, Venice, Berlin, BAFTA, Golden Globes, Emmys and anime awards.'],
    ['new', 'Keep playing in a corner', 'On computers, the Share menu can shrink the film into a small window while you browse.'],
    ['new', 'Smart downloads', 'While you watch a series, the next episodes download on their own so they are ready offline, and the ones you have watched are cleared away. In the Android, Windows and Mac apps.'],
    ['new', 'Live TV', 'Record every episode of a show from the TV guide. Rewind live TV and jump back to live with one press, on channels that allow it.'],
    ['new', 'Library groups', 'Group your library by decade, genre or rating, sort by your own stars, and jump by letter on phones.'],
    ['new', 'Crop bars and chapter marks', 'Crop bars fills the screen with the picture inside black bars. Chapters are marked on the progress bar.'],
    ['new', 'TV keyboard and carousel rows', 'MKCinema\'s own A to Z or QWERTY keys for the remote, and rows that turn like a carousel.'],
    ['better', 'Player', 'Holding Left or Right skips further the longer you hold. Controls are softer on HDR films, and you choose how soon they hide.'],
    ['better', 'Finding things', 'Sources grouped by picture quality with a line on when to pick each, filler and recap labels on anime episodes, Calendar filters, the most anticipated titles, similar addons, and Top rows for the streaming apps you picked.'],
    ['better', 'Household', 'Each seat can leave out Live TV, Sports, Music, Anime or Calendar. Party alerts tell you when someone joins or writes.'],
  ] },
  { v: '2.86.0', date: '2026-11-21', items: [
    ['new', 'Swipe to choose', 'Swipe right to save a title to your watchlist, left to skip it. Open it from Discover or the command bar.'],
    ['new', 'Critics\' Pick', 'One acclaimed film or series a day at the top of Discover.'],
    ['new', 'Calendar countdown and reminders', 'The next episode or film counts down at the top of the Calendar, and Remind me tells you when it is out. At the end of the newest episode, the player says when the next one airs.'],
    ['new', 'Alerts to Discord or Telegram', 'New episodes and your reminders can go to your own Discord channel or Telegram chat. Set it up in Settings, Devices.'],
    ['new', 'Holiday row', 'Christmas, Halloween, Thanksgiving, Valentine\'s Day and New Year films on Home in season.'],
    ['new', 'Pick a trailer', 'Titles with several trailers show them all, with pictures.'],
    ['new', 'Are you still watching?', 'After 90 minutes with nobody pressing anything, the next episode waits for a yes.'],
    ['new', 'Cinema mode', 'An official trailer for a new film before your film starts. It is off until you switch it on in Settings.'],
    ['better', 'Title pages and Home', 'Reviews from TMDB join Trakt reviews. The Home banner says New film, New series, New season or New episodes. The watch party host can bring every guest to a title page with Show everyone.'],
    ['better', 'More choices', 'Speeds up to 5x, interface sizes up to 200%, bold subtitles with a shadow choice, save a playlist as .m3u, and the screensaver can step aside so the TV sleeps.'],
  ] },
  { v: '2.85.0', date: '2026-11-17', items: [
    ['new', 'Networks row', 'Home has a new row of TV networks such as ABC, NBC, CBS, HBO, FX, BBC One and Cartoon Network. Pick one to see its most popular series.'],
    ['better', 'Streaming services row', 'The row with Netflix, Hulu, Prime Video and the others is now called Streaming services.'],
  ] },
  { v: '2.84.4', date: '2026-11-17', items: [
    ['better', 'Search is ready to type on TVs', 'Opening Search on a TV brings up the keyboard right away, and nothing covers the search box.'],
  ] },
  { v: '2.84.3', date: '2026-11-17', items: [
    ['better', 'Quicker menus on TVs', 'Moving around Home, film pages and the menu with the remote is quicker, mostly on Fire TV Sticks.'],
  ] },
  { v: '2.84.2', date: '2026-11-17', items: [
    ['better', 'Updates wait for your film', 'The message about a new version no longer appears over a film or show that is playing. It shows when you close the player.'],
  ] },
  { v: '2.84.1', date: '2026-11-17', items: [
    ['better', 'Network pages line up', 'On a network page, the large logo no longer sits under the menu or over the text.'],
  ] },
  { v: '2.84.0', date: '2026-11-17', items: [
    ['new', 'Link a phone, TV or computer without a password', 'A new device can now get your synced keys and addons from one that already has them. It shows a code, you scan or type it on the other device, and it is done. Accounts that sign in with Google now sync keys and addon links too.'],
    ['better', 'No more sliding menus', 'Tab and chip rows in Music, Library, Live TV and Anime now show what fits and keep the rest under More. On TVs, long rows wrap onto a second line, so nothing is cut off at the edge.'],
  ] },
  { v: '2.83.8', date: '2026-11-17', items: [
    ['better', 'Sliders work with the remote', 'On a TV, Left and Right now move a slider in Settings. Up and Down go to the next setting.'],
    ['better', 'Film trailers stay in MKCinema on TVs', 'Film trailers now play inside MKCinema on every TV, so the Back button closes the film trailer and returns you to where you were.'],
  ] },
  { v: '2.83.7', date: '2026-11-17', items: [
    ['new', 'Logo effects', 'On Home, the logo of the featured title now rises into place and a light sweep crosses it. It is on by default where your device keeps up. You can turn it off in Settings under Performance.'],
    ['better', 'Simpler Play button', 'The Play button on a title page is shorter and shows the episode and the time it continues from.'],
    ['better', 'Tidier network pages', 'Network and universe pages now have one dropdown instead of a long row of buttons, and the network logo is larger.'],
    ['better', 'Film trailers without subtitles', 'Film trailers now start without subtitles.'],
  ] },
  { v: '2.83.6', date: '2026-11-17', items: [
    ['better', 'Lighter and faster', 'Loading placeholders and the title page logo no longer keep the page busy, so pages open and scroll more smoothly, especially on phones.'],
    ['fix', 'More MKV files play', 'Some MKV files that would not start now play.'],
    ['fix', 'Player controls stay in place', 'Two fingers on the player no longer zoom the controls.'],
    ['fix', 'Home reloads by itself', 'If Home opens empty, it now loads again by itself.'],
  ] },
  { v: '2.83.5', date: '2026-11-17', items: [
    ['better', 'Settings, redone', 'Settings now look like Home and are easier to find your way around: six clear groups, and a new Music and Live TV page for your playlists, sports scores and music sources.'],
    ['better', 'Sharper Top 10', 'The Top 10 numbers have a finer look and are fully visible on every screen.'],
  ] },
  { v: '2.83.4', date: '2026-11-17', items: [
    ['better', 'Fewer buttons, simpler pages', 'Long rows of genre and mood buttons in Music, Movies and Series are now tidy dropdowns, and the music bar at the bottom of phones lines up properly.'],
  ] },
  { v: '2.83.3', date: '2026-11-17', items: [
    ['better', 'Tidier sections on phones', 'On phones the sections bar now shows the main sections in full and keeps the rest under More, so nothing is cut off at the edges.'],
  ] },
  { v: '2.83.2', date: '2026-11-17', items: [
    ['better', 'Smoother scrolling on computers', 'Posters no longer tilt and flicker as they slide under the pointer while you scroll, so Library, Home and Discover scroll smoothly, most of all on a Mac.'],
    ['better', 'MKCinema for Mac 1.3.2', 'Runs on the newest macOS, finds torrent peers faster and saves .m3u playlists to Downloads. Settings › Updates offers it.'],
  ] },
  { v: '2.83.1', date: '2026-11-17', items: [
    ['better', 'TVs always use MKCinema\'s own player', 'On a TV, films always play in MKCinema\'s own player with every sound format, even if a phone on your account opens films in another app.'],
    ['better', 'Torrents on your computer', 'Torrent sources now get the time they need to find peers, show how many peers they found while they start, and tell you plainly when nobody is sharing a torrent. The Mac app also saves .m3u playlists again.'],
  ] },
  { v: '2.83.0', date: '2026-11-17', items: [
    ['new', 'Music', 'Charts, artists, albums, live radio and lyrics that follow the song. Your own music plays in full from Plex, Jellyfin, Emby, Navidrome or files on your device, and keeps playing while you browse.'],
    ['new', 'Scores and tables', '22 leagues with game pages, league tables, your teams first and score alerts. Hide scores keeps it spoiler-free.'],
    ['new', 'Your own Ambient Mode', 'Ambient Studio turns the screensaver into yours: your own photos from your phone or computer (send them to the TV with a code), slow drift or 3D depth, dust, fog or embers, colour, film grain and the clock. Try it full screen before you save. And a few secrets are hidden around the app.'],
    ['new', 'Continue watching on your home screen', 'MKCinema for Android has a home-screen widget: what you were watching, how much is left, and Resume. Home can also show small cards for your next episode, tonight’s game and party invites. Switch them on in Settings › Home.'],
    ['better', 'A simpler video player', 'The player now has four buttons on the right: Share, Audio & subtitles, Settings and Full screen. Settings has four tabs (Playback, Picture, Sound, More), nothing shows up in two places, and subtitles are grouped by language with your own languages on top.'],
    ['new', 'Rate what you watch', 'Rate films and shows with half stars. Ratings go to Trakt and Simkl too. Continue watching shows how many episodes are left.'],
    ['new', 'Playback info', 'Press I while watching for playback info, and see what this device plays in Settings › Help. Update all your playlists at once and pick which show on each seat; the guide shows episode titles.'],
    ['better', 'More room on phones', 'Pages on phones breathe more: more space under the menu bar, and the Library filters fit on two rows.'],
  ] },
  { v: '2.82.0', date: '2026-11-17', items: [
    ['new', 'Screen mirroring', 'Show your Android phone or your computer on any MKCinema screen. Open Phone › Screen mirroring on the TV, type the code on your phone, and your screen and its sound appear.'],
    ['new', 'Xbox and PlayStation', 'Open app.mkcinema.app in Microsoft Edge on Xbox, or in the PlayStation\'s built-in browser, and MKCinema switches to the TV layout. The controller is the remote: the D-pad moves, A picks, B goes back.'],
    ['new', 'Updates, all in one place', 'Settings › Updates shows the version on this device next to the newest one, with one Update button for MKCinema, the Android or TV app and the Windows or Mac app. A dot on the ☰ menu tells you when an update is waiting.'],
  ] },
  { v: '2.81.0', date: '2026-11-17', items: [
    ['new', 'MK Remote on iPhone', 'iPhone and iPad can keep the remote on the Home Screen, where it opens full screen like an app. Scan your TV’s code, and the remote shows you how in three taps. Buttons now give a small tap you can feel on iPhone, the screen stays on while you use the remote, and the keyboard no longer covers what you type.'],
    ['better', 'One menu on every screen', 'TVs, phones, tablets and computers now share the same floating menu at the top, so everything is in the same place wherever you watch. On a TV, press Up to reach it and Back to close its menu.'],
  ] },
  { v: '2.80.2', date: '2026-11-17', items: [
    ['improved', 'Menu and Miko, your way', 'The menu has a close button and the page behind it stays still. In Settings › Appearance you can take Miko off the Home screen or switch her off completely.'],
  ] },
  { v: '2.80.1', date: '2026-11-17', items: [
    ['better', 'Smoother with a keyboard', 'Arrow keys on a keyboard, or on a TV box that works like a tablet, now move like a TV remote: you start on Play, the row you\'re on stays in view, holding a key moves straight through and drop-downs no longer catch the arrows.'],
  ] },
  { v: '2.80.0', date: '2026-11-17', items: [
    ['new', 'A simpler MKCinema', 'One floating bar with Home, Movies, Series, Anime, Live TV and Library, plus Search and a menu that names everything else. Films have one Play button with Watchlist and More beside it, and sources open when you press Choose a source. First open goes straight to Home.'],
    ['new', 'Live TV and Sports, one page', 'The next big game sits on top with a countdown and the games coming up beside it. If your channels show it, Watch on takes you there. Channels and the sports in your sources are one tap apart.'],
  ] },
  { v: '2.79.0', date: '2026-11-17', items: [
    ['better', 'Lite mode for slower TVs', 'Fire TV Sticks and other TVs with little memory now get Lite mode: every feature and the same look, but nothing animates, rows start shorter and the banner stays put, so the remote stays quick. Settings › Performance on a TV.'],
  ] },
  { v: '2.78.1', date: '2026-11-17', items: [
    ['new', 'Guests by link', 'Send a party link to anyone. They join in one tap with camera and microphone, no account or setup, and if they have no streams of their own they see your screen. You can remove people or close the door any time.'],
  ] },
  { v: '2.78.0', date: '2026-11-17', items: [
    ['better', 'Split Screen on phones', 'Split Screen now stays sideways when you start it from a film on your phone or tablet, with a layout that fits. Each screen has its own subtitles button, so you can read along in every one.'],
  ] },
  { v: '2.77.0', date: '2026-11-17', items: [
    ['new', 'Layout Studio: make Home yours', 'Pick a look, a top or side menu, small, medium or large cards and a full, short or no banner, then move and hide rows. A live preview shows it on a computer, a TV and a phone before you save. It syncs to all your devices. Build it on your computer and press Send layout to TV to put it on a Fire TV or smart TV with a short code, or share a link so anyone can try it, with Undo one press away.'],
  ] },
  { v: '2.75.5', date: '2026-11-17', items: [
    ['new', 'MKCinema Player on Android phones and tablets', 'Every film plays in our own engine inside the normal player, so every audio language and subtitle in the file shows in Audio & subtitles and switches instantly.'],
    ['better', 'Whole descriptions on Home', 'The text under the featured title now shows in full, with no waiting for it to scroll.'],
  ] },
  { v: '2.75.0', date: '2026-11-17', items: [
    ['new', 'Collections on Home', 'Folders on Home can have a cover picture, a description and rows of their own. Add one from a code or a link in Settings › Home, or make your own at mkcinema.app/collections.'],
    ['new', 'Films in the Calendar', 'The Calendar now shows films from your watchlist on the day they reach cinemas and homes in your region, with a new 90 days view.'],
    ['new', 'Live TV in a corner', 'Leave a channel and it keeps playing in a small window while you browse the guide. Press it to go back to full screen.'],
    ['new', 'Sports on your channels', 'Sports now finds games in your own TV guide, on now and coming up, and tunes the channel that shows them.'],
    ['better', 'Remembers your pick', 'Choose a source yourself and the same addon and quality are tried first next time for that show.'],
  ] },
  { v: '2.73.6', date: '2026-11-16', items: [
    ['better', 'Addons install on more networks', 'Addons kept on GitHub now load even where a network or blocker stops GitHub’s file address, and when an addon can’t be added, MKCinema says why and what to try.'],
  ] },
  { v: '2.73.5', date: '2026-11-15', items: [
    ['new', 'Remove Peak Cinema from Home', 'Don\'t use Peak Cinema? Remove it from Home with one press, or switch it off in Settings › Home. The rows below move up to fill the space.'],
  ] },
  { v: '2.73.4', date: '2026-11-15', items: [
    ['new', 'Add your streams', 'New here? Home now points you to the addon manager, where you add your sources in about a minute, with a link to the Get started guide.'],
  ] },
  { v: '2.73.3', date: '2026-11-15', items: [
    ['better', 'Faster on TVs', 'Home opens sooner and the remote feels snappier. The TV now builds only the rows you are about to reach, and the page starts up with less work.'],
  ] },
  { v: '2.73.2', date: '2026-11-15', items: [
    ['new', 'Simkl sign-in with a QR code', 'Scan a code on the TV with your phone and say yes on Simkl. No keys to paste.'],
    ['new', 'Light looks: Daylight and Linen', 'Two light looks for bright rooms, next to the dark ones. Settings › Appearance › Dark or light.'],
    ['better', 'Every catalog on Home', 'Home now shows every catalog your addons list, not only the first 16, including ones that need a genre. Extra rows load a few at a time so Home stays quick.'],
  ] },
  { v: '2.73.1', date: '2026-11-15', items: [
    ['better', 'Side menu on TVs', 'On TVs, the menu now sits down the left side by default, the way TV apps do. Prefer it on top? Settings › Appearance.'],
  ] },
  { v: '2.73.0', date: '2026-11-15', items: [
    ['new', 'Live TV made for the remote', 'Switch channels with Up/Down or Channel +/-, type a channel number, press 0 for the last channel, and see what is on now and next. The guide shows channel numbers, looks back and ahead, keeps Recently watched, and lets you hide channels or whole groups. Guides match more channels, and playlist films and series get their own tabs.'],
  ] },
  { v: '2.72.1', date: '2026-11-15', items: [
    ['fixed', 'Pick the language on any file', 'In the Android app, files whose languages can’t be read in the player now open in the Android player at the same moment, with every language in the file to choose from. Subtitles with the same name are numbered.'],
  ] },
  { v: '2.72.0', date: '2026-11-15', items: [
    ['new', 'Audio and subtitles together', 'One button now shows the sound tracks and subtitles side by side. Files with several languages can switch to any of them right in the player.'],
    ['new', 'MK Remote for Android', 'MK Remote is a small, free app for Android phones: open it and you are on the remote. The phone’s volume buttons turn the TV’s volume while a film plays, the screen stays on, and scanning the TV’s code opens it straight away. Get it at mkcinema.app/remote-app.'],
  ] },
  { v: '2.71.4', date: '2026-11-13', items: [
    ['new', 'Native player for Windows', 'Windows app 1.6.0: a true native player. Films play in mpv\'s engine with hardware decoding, HDR, and DTS, TrueHD and Dolby sound without converting, under the same MKCinema controls.'],
  ] },
  { v: '2.71.3', date: '2026-11-13', items: [
    ['better', 'Debrid, explained', 'Settings › Debrid now says when you still need a stream addon, with a button to the addon manager. Your debrid account turns what stream addons find into fast, direct streams.'],
  ] },
  { v: '2.71.2', date: '2026-11-13', items: [
    ['better', 'Two screens, stacked', 'In Split Screen, two screens now sit one above the other, each using the full width. Prefer left and right? Pick it under Layout and MKCinema remembers.'],
    ['fixed', 'Full screen in the Windows app', 'Windows app: full screen now keeps the film on screen with the built-in player.'],
  ] },
  { v: '2.71.1', date: '2026-11-13', items: [
    ['fixed', 'Tablet side menu', 'Tablet side menu: every button responds to a tap again.'],
  ] },
  { v: '2.71.0', date: '2026-11-13', items: [
    ['new', 'Split Screen, rebuilt', 'Press Split Screen in the player, pick 2, 3 or 4 screens and place a film, episode, channel or link in each. Move them around as you like. Every title loads as soon as it is placed, so Start all starts them together.'],
  ] },
  { v: '2.70.5', date: '2026-11-13', items: [
    ['better', 'Steadier everyday', 'Steadier everyday behaviour across Home, the player, Live TV, recordings, Social Hub, Peak Cinema, the phone remote and Miko, faster recovery from slow connections, and smoother remote control on TVs.'],
  ] },
  { v: '2.70.4', date: '2026-11-13', items: [
    ['better', 'Smoother playback and sources', 'Smart Play continues where you are, source switches keep your place, AI captions and Peak Cinema run steadier, channel search is faster, and recordings, watch parties and the phone remote are steadier.'],
  ] },
  { v: '2.70.3', date: '2026-11-13', items: [
    ['better', 'Steadier playback and recording', 'Progress saves reliably after skipped intros, episode sources stay in step, Peak Cinema reopens cleanly, back-to-back recordings work, and older TVs and iPhones are better supported.'],
  ] },
  { v: '2.70.2', date: '2026-11-13', items: [
    ['fixed', 'Live TV on Android phones', 'On Android phones, live TV and sports now play in the Android app\'s own player.'],
  ] },
  { v: '2.70.1', date: '2026-11-13', items: [
    ['better', 'Every debrid key at once', 'Add keys for more than one debrid service and MKCinema uses them all: each film plays from whichever service already has it.'],
  ] },
  { v: '2.70.0', date: '2026-11-13', items: [
    ['new', 'More for the whole house', 'Hold a Continue watching card to mark it watched or take it off the row. Your Jellyfin and Emby libraries now show up as rows and in search, and what you finish is marked watched on your server too. Anime episodes find more sources, with more intro skips. A new option: sources grouped by addon. The Android app can now update by itself.'],
  ] },
  { v: '2.69.11', date: '2026-11-13', items: [
    ['new', 'Android player', 'Phone player: play every film in the Android app\'s own video player. Pick it in Settings › Playback › Phone player.'],
  ] },
  { v: '2.69.10', date: '2026-11-13', items: [
    ['better', 'Tablets', 'Tablets: bigger text and cards, and the side menu slides away until you need it.'],
    ['fixed', 'Phone player', 'On Android phones and tablets, films always open in the MKCinema player again.'],
  ] },
  { v: '2.69.9', date: '2026-11-13', items: [
    ['better', 'Simple phone remote', 'The pairing code appears instantly, and the remote on your phone is simpler: one screen, a big D-pad, and everything extra in the menu.'],
  ] },
  { v: '2.69.8', date: '2026-11-13', items: [
    ['better', 'Every TV from Android', 'Send to TV in the Android app lists every TV it finds, and you can add a TV that is not listed by its address.'],
  ] },
  { v: '2.69.7', date: '2026-11-13', items: [
    ['better', 'Google sign-in on iPhone and iPad', 'Continue with Google in the iPhone and iPad home-screen app now signs in right inside the app.'],
  ] },
  { v: '2.69.6', date: '2026-11-13', items: [
    ['new', 'Apple TV from Android', 'The Android app sends films to your Apple TV with AirPlay. Pick it from Send to TV and type the code it shows the first time.'],
    ['better', 'Addons note', 'The Enter password button on the addons note works again.'],
  ] },
  { v: '2.69.5', date: '2026-11-13', items: [
    ['better', 'Smoother Google sign-in', 'Google sign-in is quicker and simpler, ready for the next Android, Windows and Mac apps.'],
  ] },
  { v: '2.69.4', date: '2026-11-13', items: [
    ['better', 'Google sign-in everywhere', 'Continue with Google now works in the iPhone and iPad home-screen app, the Android, Windows and Mac apps, and on TVs through your phone.'],
  ] },
  { v: '2.69.3', date: '2026-11-13', items: [
    ['new', 'Sign in with Google', 'One tap on the Account page, no password to remember.'],
    ['new', 'Watch on your TV', 'A TV button at the top of the main page connects to your TV before you press play, so the film goes straight to the big screen.'],
    ['better', 'Subtitles on your TV', 'With AirPlay on, MKCinema switches to the subtitles inside the file so they show on your TV, and explains Screen Mirroring when there are none.'],
  ] },
  { v: '2.69.2', date: '2026-11-12', items: [
    ['better', 'AirPlay for MKV files', 'Send to TV on iPhone and iPad now gets a TV-ready copy of MKV files from your debrid service, so the film plays on your TV with the picture.'],
  ] },
  { v: '2.69.1', date: '2026-11-12', items: [
    ['better', 'AirPlay with the picture', 'Send to TV on iPhone and iPad now switches to a source AirPlay can show, so your TV gets the film, not just the sound.'],
    ['better', 'No more double pictures', '3D copies, which show the same film twice side by side, are no longer picked for you. They are tagged 3D in the source list.'],
  ] },
  { v: '2.69.0', date: '2026-11-12', items: [
    ['new', 'Discover', 'Discover: a new page in the menu with trending films and series, new releases to watch at home, brand-new series and little-known gems.'],
  ] },
  { v: '2.68.4', date: '2026-11-12', items: [
    ['better', 'Peak Cinema in your language', 'Peak Cinema now checks each file’s own audio track and plays only scenes in your language.'],
  ] },
  { v: '2.68.3', date: '2026-11-12', items: [
    ['new', 'Peak Cinema your way', 'Peak Cinema: choose Films, Series or Anime, each with its own genres.'],
  ] },
  { v: '2.68.2', date: '2026-11-12', items: [
    ['better', 'Smoother panels', 'Panels open smoothly: no more jumps or flicker behind them, and the update card waits until the app has finished starting.'],
  ] },
  { v: '2.68.1', date: '2026-11-12', items: [
    ['better', 'Peak Cinema with series', 'Peak Cinema now surfs series too, and only plays scenes in your language.'],
  ] },
  { v: '2.68.0', date: '2026-11-12', items: [
    ['new', 'Your cloud', 'Browse and play the films and episodes already in your debrid account, from Library or Settings › Debrid.'],
    ['new', 'Setup links', 'Pass your whole addon setup to another screen or a friend in one press. It always asks before adding anything.'],
    ['new', 'Folders on Home', 'Put any row into a folder from Arrange Home, and share a folder with a short code.'],
    ['better', 'A faster Home', 'Home opens instantly with your last rows, then refreshes quietly, and keeps your place when you come back.'],
    ['new', 'Shuffle, chapters and remembered subtitles', 'Shuffle a series, jump by chapter in the player, and your subtitle choice is remembered for each title.'],
    ['new', 'More subtitle choices', 'Forced subtitles for foreign-language scenes, an option to hide SDH, and an option to wait for your language at the start.'],
    ['new', 'Trakt reviews', 'Reviews on film and series pages, with spoilers covered until you open them.'],
    ['better', 'Clearer details', 'More detail in the audio menu, dates in your language, logos and trailers in your language, and Search again on the source list.'],
    ['better', 'Smoother on TVs', 'Calmer artwork while you scroll, live TV that rides out short outages, and a source speed test in Settings › Help.'],
  ] },
  { v: '2.67.5', date: '2026-11-12', items: [
    ['better', 'Smoother video starts and stops', 'Opening and closing a video on Android is now clean and steady, with no flashes, and the loading logo moves more smoothly on phones.'],
  ] },
  { v: '2.67.4', date: '2026-11-11', items: [
    ['better', 'Miko’s natural voice', 'Miko’s natural voice is now on by default when she reads answers aloud, much faster on newer phones and computers, with smoother, more natural reading.'],
  ] },
  { v: '2.67.3', date: '2026-11-11', items: [
    ['better', 'Miko follows the conversation', 'Answer Miko’s question with a simple “yes” and she does what she offered, and her answers read cleaner.'],
  ] },
  { v: '2.67.2', date: '2026-11-11', items: [
    ['new', 'Miko’s built-in AI', 'Miko now has a built-in AI, free for everyone. Say anything in your own words, no key needed. Your own Groq or Gemini key still works in Miko’s settings.'],
  ] },
  { v: '2.67.1', date: '2026-11-11', items: [
    ['better', 'Your TV service adds first time', 'In the Android and Android TV app, a TV service on plain http:// (or one that doesn’t allow web pages) now adds straight from Live TV › Add playlist.'],
    ['better', 'Sharper picks on Android TV', 'Smart Play on Android TV now picks for the TV player, which plays MKV, HEVC and HDR on the box’s own hardware, so it no longer settles for a lower quality file. When a source won’t open, the next one goes straight to the TV player.'],
    ['better', 'Smoother on smaller TV boxes', 'Held arrows no longer run ahead of the screen, and the side menu folds away as soon as you pick a page.'],
    ['better', 'Fewer stops on film pages', 'With a remote, the director, writers and cast are now one stop: Left and Right move along the names, Up and Down move past them.'],
  ] },
  { v: '2.67.0', date: '2026-11-11', items: [
    ['new', '30 languages', 'MKCinema now speaks 30 languages besides English, including 中文, العربية, Русский, 日本語, 한국어, Bahasa Indonesia, Türkçe and Kiswahili, and every menu, setting and message is translated. Pick one in Settings › Appearance › Language.'],
    ['new', 'Record live TV', 'Record the channel you’re watching (for 30 minutes, an hour, until the programme ends, or until you stop), or pick a programme later in the guide and it records when it starts. Xtream catch-up programmes save to a file in one press. Find them all in Live TV › Recordings.'],
    ['better', 'Recording in the Android app', 'The Android and Android TV app records any channel from your TV service, keeps going in the background, and plays your recordings from Library › Downloads.'],
    ['new', 'Any TV service on your computer', 'In the MKCinema app for Windows and Mac, TV services on plain http:// now work: your playlist, Xtream login, guide, catch-up, films and series all load and play.'],
    ['new', 'Addon health check', 'Addons › Check my addons tests every addon: how fast it answers, whether its catalogs, sources and subtitles work, and whether its key or setup has a problem. Then it tells you in plain words what to fix.'],
    ['new', 'One-press fixes', 'Turn off the addon that slows every Play, move a slow one down, keep one copy of an addon installed twice, or open its setup page to renew a key.'],
    ['better', 'See the slow one at a glance', 'After a check, each addon in your list shows Healthy, Slow, Needs setup or Not working, with how long it takes to find sources.'],
  ] },
  { v: '2.66.2', date: '2026-11-11', items: [
    ['better', 'Dolby Vision plays in more browsers', 'Dolby Vision films that carry an HDR10 picture now play in browsers that decode HEVC, shown in HDR10. Films without one still go to a player that can show them.'],
  ] },
  { v: '2.66.1', date: '2026-11-11', items: [
    ['new', 'Copy a source’s link in one tap', 'Every source now has a link button: copy the stream link or file name.'],

    ['better', 'Links follow your pick', 'When your source fails and MKCinema tries backups, the copy and player buttons on the last screen use the source you picked.'],
    ['better', 'Sharper Smart Play picks', 'More 1080p sources are checked before Smart Play settles, so it starts in 720p less often.'],
    ['better', 'Your audio language more often', 'In browsers that can’t switch tracks inside a file, Smart Play prefers copies with only your audio language.'],
  ] },
  { v: '2.66.0', date: '2026-11-11', items: [
    ['new', 'The Social Hub', 'Friends is now the Social Hub: a live feed, your friends, their activity and your profile in one place, with who is online right beside it on bigger screens.'],
    ['new', 'Posts, reactions and replies', 'Share what you are watching or how a film made you feel, attach a title, react with 🔥 😂 😭 😮 ❤️ 👍 and reply under any post.'],
    ['new', 'Tag your friends', 'Type @ and a friend’s name to tag them in a post or reply. They get a notification in the hub.'],
    ['new', 'How I’m feeling', 'Set a mood and a short status that friends see next to your name. It clears itself after a few hours, or stays until you change it.'],
    ['better', 'Made for phones', 'On phones the hub fills the screen, every screen scrolls, and nothing gets cut off at the edges.'],
  ] },
  { v: '2.65.1', date: '2026-11-11', items: [
    ['better', 'Friends colours fit on phones', 'Profile colours in Friends setup now show in full on narrow screens, including the selected ring.'],
  ] },
  { v: '2.65.0', date: '2026-11-11', items: [
    ['new', 'Miko picks like a film buff', 'Ask for “something like Arrival but scarier”, “a Korean thriller under 2 hours” or “Christmas films for the kids” and she picks real, fitting titles, re-ranked for your taste on your device.'],
    ['better', 'Scrub previews show right away', 'The picture preview above the progress bar now appears almost instantly while you drag to find your spot.'],
    ['new', 'Free AI keys and a natural voice', 'Add a free Groq or Gemini key in Miko’s settings to chat in your own words, and turn on her new natural voice under Read answers aloud.'],
  ] },
  { v: '2.64.4', date: '2026-11-11', items: [
    ['fix', 'Friends setup scrolls on phones', 'On phones, the username screen now scrolls, so the Save button is always within reach.'],
  ] },
  { v: '2.64.3', date: '2026-11-11', items: [
    ['better', 'Tidier phone menus', 'On phones, the top bar buttons now fit inside the bar, and the side menu is a slimmer panel with rounded corners.'],
    ['fix', 'Friends setup fits the screen', 'The username box and colour choices no longer get cut off at the edges.'],
  ] },
  { v: '2.64.2', date: '2026-11-11', items: [
    ['better', 'Opens straight to Home', 'The web app no longer plays an opening animation. The MKCinema loading screen shows while Home gets ready, then you are in.'],
  ] },
  { v: '2.64.1', date: '2026-11-11', items: [
    ['better', 'Addons start instantly', 'Addons start instantly from a saved copy and keep working if their server blinks. If Cinemeta ever stops answering, Home, search and title pages carry on from TMDB.'],
  ] },
  { v: '2.64.0', date: '2026-11-10', items: [
    ['fix', 'TV remote in Settings and X-Ray', 'On TVs, Settings pages open at the top and the remote walks every row, and the remote can now move into X-Ray: press Left from the player controls, then OK on an actor. Back returns.'],
    ['better', 'Fewer interruptions mid-film', 'When the connection to a source drops or freezes, the player now reconnects to the same copy at the same second, and waits for your network to come back, before it tries another copy. Your audio language and subtitles stay as they were.'],
    ['new', 'Cloud convert', 'When a file from your debrid service won’t play in your browser (its format, no sound, or Safari) and no other copy is left, MKCinema asks your own service for the web-ready version it makes, where the service offers one, and plays that instead. Nothing passes through MKCinema.'],
    ['better', 'A cleaner X-Ray', 'Pause and X-Ray shows one calm panel: the cast with their faces, who made it, the story, and quick actions for this moment. Picture and sound details fold away until you want them.'],
    ['better', 'Settings, easier to scan', 'Long Settings pages are split into short, named groups, menus sit beside their label on phones, and watch parties, film nights and ticket stubs have their own page, Watch together. Every setting is still there.'],
    ['new', 'Social hub', 'Friends now has three tabs. Activity shows who is watching now, what friends finished lately and a friendly this-month board. You shows your profile, trophies and stats, and a QR code to carry it all to your phone.'],
    ['new', 'Profiles and trophies', 'Add a short bio and four favourites, and earn trophies as you watch: first feature to 250 films, streaks, marathons, night owl, years on MKCinema and more. Tap a friend to see their profile and what you both watched.'],
    ['new', 'Kudos', 'Give a friend a small thank-you: Great taste, Party host, Gem finder, Binge legend or Great company. Take it back any time.'],
    ['better', 'Your history stays yours', 'Sharing what you watch is off until you turn it on, comes from one seat only, and single titles can be hidden. Trophies can be hidden too.'],
    ['new', 'Ideas and thank-you notes', 'Suggest a feature or send a thank-you note from Settings › Ideas & thanks. If you are signed in, you can see whether your idea is planned or done, and any reply.'],
    ['better', 'Play stands out', 'The Play and Smart Play buttons now glow with a soft light that runs round their edge, so the next thing to press is easy to find. It stays still on TVs, Low graphics and Reduce motion.'],
    ['better', 'Peak Cinema in your language', 'Peak Cinema now only plays scenes in your audio language. Releases dubbed in other languages, and untagged copies of films made in another language, are skipped.'],
    ['fix', 'One sound on Who’s watching', 'The profile picker no longer plays its sound twice when it opens.'],
    ['new', 'Miko got a lot more human', 'Miko remembers your name, chats back, understands “the second one” and “the other one”, can continue what you were watching or surprise you from your watchlist, and speaks with a natural female voice.'],
    ['fix', 'Starts normally with damaged saved data', 'MKCinema now starts normally even if some saved data on your device gets damaged, and newly added addons are still kept when your browser’s storage is full.'],
    ['better', 'Smoother Home', 'Home rows below the screen are skipped until you scroll to them, so Home starts lighter on phones and TVs.'],
  ] },
  { v: '2.63.1', date: '2026-11-10', items: [
    ['better', 'Faster screen changes', 'Moving between screens now does about half the styling work, most noticeable on TVs.'],
  ] },
  { v: '2.63.0', date: '2026-11-10', items: [
    ['new', 'Friends', 'Choose a username and display name, then add friends by typing their username. See who is online and, if they choose to share it, what they are watching, and open the same title in one press. Requests need their OK, and Remove, Block and Report are always one tap away.'],
    ['new', 'Messages and watch party invites', 'Chat with friends inside MKCinema, and send a watch party invite they can join straight from the chat. Messages never pop up over a film: the Friends button shows a count instead.'],
    ['new', 'Calls that wait for the credits', 'Call a friend by voice, with camera if you like. Calls are off until you turn them on in Settings › Friends, and “When I’m not watching” never rings during a film: your friend sees you are busy and you get a missed call later.'],
    ['new', 'Xtream logins, done properly', 'Sign in with your TV service’s Xtream login and MKCinema now reads the service itself: your account (active, end date, screens in use), live channels in their categories, Catch-up for channels that keep past programmes, and Movies and Series with every season and episode.'],
    ['better', 'Your TV service in the Android app', 'In the Android and Android TV app (1.10.0 and later), any TV service you add loads directly, plain http:// ones included, and channels, catch-up, films and episodes play in the app’s own player.'],
    ['better', 'Multi-language files on Android phones', 'Android phones: multi-language files start in your audio language.'],
  ] },
  { v: '2.62.6', date: '2026-11-10', items: [
    ['better', 'Your audio language plays first', 'When a film or episode has more than one language, MKCinema now starts the one you chose in Settings (Preferred audio language, or Audio language) wherever this device lets it choose: MKV files in the built-in player, streams with several audio tracks, Safari and the Mac app, debrid services that offer their own streams, and the TV player. Picking a language in the Audio menu still wins.'],
    ['better', 'More sources play in the app', 'Sources an addon marks as not web-ready now play in MKCinema’s own player when this device can handle them, and Smart Play can pick them, instead of stopping at a “Try in browser” screen. If one won’t play, MKCinema moves to the next copy by itself.'],
  ] },
  { v: '2.62.5', date: '2026-11-08', items: [
    ['better', 'Finds a working copy before it plays', 'When Play picks a copy for you, MKCinema now checks the best few first, behind the title’s logo with “Sourcing a working copy…”, and starts one whose picture shows and whose sound plays here. A copy that fails is no longer shown as an error, and the time always starts at 0:00 (or where you left off).'],
    ['better', 'A bigger, smoother side menu', 'On computers the side menu now has larger names and icons that are easier to read, and it glides open and closed instead of snapping.'],
  ] },
  { v: '2.62.4', date: '2026-11-08', items: [
    ['new', 'Top 10s for every taste', 'The Top 10 on Home now stands out, and you can change it: Top 10 worldwide or in your country, on one network, in one category, or from one year or decade.'],
    ['new', 'A home for Series, and one for Films', 'Series and Films now open with their own Top 10, with the same filters, and the networks, before the rows.'],
    ['new', 'Pick a year anywhere', 'A Year menu sits next to every catalog and genre in Films and Series, and on each network page.'],
    ['better', 'Peak Cinema, front and centre', 'Peak Cinema now sits right under the Top 10. Tap Start surfing for ninety-second scenes, back to back, and keep watching the one that grabs you.'],
  ] },
  { v: '2.62.3', date: '2026-11-08', items: [
    ['new', 'Miko is on every screen', 'Tap Miko in the bottom-right corner of any screen and say or type what you want: “play Dune”, “trailer for Oppenheimer”, “who’s in this?”, “films with Zendaya”, “open my library”, “something funny for tonight”. She steps aside while a film plays. Don’t want her? Turn her off in Settings › Appearance.'],
  ] },
  { v: '2.62.2', date: '2026-11-08', items: [
    ['fixed', 'Addons follow you to every device', 'Addons now follow you to every device you sign in on.'],
  ] },
  { v: '2.62.1', date: '2026-11-08', items: [
    ['better', 'Sized for your screen', 'On phones held upright, MKCinema now fills the screen at a comfortable size even when your phone is set to show more on screen. Big computer screens get a larger home screen too. Interface size in Settings still lets you fine-tune it.'],
    ['better', 'A side menu you can’t miss', 'The side menu now sits right against the left edge of the screen. Push the mouse to the edge and it opens every time, smoothly, and its highlights sit neatly inside it.'],
  ] },
  { v: '2.61.3', date: '2026-11-08', items: [
    ['better', 'Smart Play skips bad links', 'Smart Play now passes over camera recordings, sample clips, archives and files too small to be the real film. It remembers links that didn’t work and file servers that are down, so it tries them last next time, and it checks the best sources as you reach for Smart Play. When a source is slow, it switches sooner to one that already checked out. All of this stays on your device.'],
  ] },
  { v: '2.61.2', date: '2026-11-08', items: [
    ['better', 'Films start on the first try in the MKCinema player', 'With Highest quality set to 4K, Play now in the MKCinema player now starts with a 1080p source, since most 4K files can’t play in a browser. 4K is still used when it is the only choice, and the TV player keeps your full setting.'],
  ] },
  { v: '2.61.1', date: '2026-11-08', items: [
    ['new', 'Recovery code', 'The next time you sign in, MKCinema gives you a recovery code. If you ever forget your password, it brings your synced keys back. You can make a new one in Settings › Debrid.'],
  ] },
  { v: '2.61.0', date: '2026-11-08', items: [
    ['better', 'Faster sync between your devices', 'A change on your phone shows up on your TV almost at once, and anything you change offline is sent the moment you are back online.'],
    ['fixed', 'No more waiting clips', 'Some sources that are not ready yet send a short waiting clip instead of the film. MKCinema now spots it and moves on to the next source by itself.'],
    ['new', 'Straight to the scene after the credits', 'When the credits are followed by more of the episode or film, Skip credits takes you right to it.'],
    ['new', 'Intros, recaps and credits skip themselves', 'When MKCinema knows where an intro, a “previously on” recap or the credits are, it now skips them for you. A Watch button shows for a few seconds in case you wanted to see it. Choose Automatically, a Skip button, or Off in Settings › Playback.'],
  ] },
  { v: '2.60.2', date: '2026-11-08', items: [
    ['fixed', 'A quieter sync notice', 'The “synced from your account” message after you sign in no longer covers buttons. It is now a small note in the corner that you can tap straight through, and it fades away on its own.'],
  ] },
  { v: '2.60.1', date: '2026-11-08', items: [
    ['fixed', 'The right audio language is ticked', 'On some films in Chrome and on Android, the Audio menu ticked one language while another was playing, and picking it played the wrong one. It now ticks the language you hear, and picking another switches to it.'],
    ['better', 'A source your device can play comes first', 'Play now picks a source your phone, tablet or computer can actually play, so films start on the first try more often. On phones it also starts with 1080p instead of huge 4K files.'],
    ['better', 'A tidier Audio menu', 'The Audio tab now lists the language first, then sound mode, volume and audio delay, in one consistent style, with a tick beside what is playing.'],
  ] },
  { v: '2.60.0', date: '2026-11-08', items: [
    ['new', 'Captions for films without subtitles', 'No subtitles for a film? Open Subtitles and tap Make captions with AI. MKCinema listens to the film on your device and writes captions a minute or two ahead of what you’re watching, and English viewers get foreign films translated into English. The speech model downloads once (about 77 MB), and the sound never leaves your device. It works on sources that let the browser read the file, and best on computers. For everything else, the same menu shows how to switch on Live Caption on your phone or computer.'],
  ] },
  { v: '2.59.2', date: '2026-11-08', items: [
    ['better', 'Films start on the first try', 'Sources get more time to start on their first play, so a film no longer gives up on links that were just getting ready.'],
    ['better', 'Steadier page changes', 'Moving between films, shows and Home no longer blinks to black: the next page fades in over the last one, a title’s backdrop stays put until the new one has loaded, and the Home banner text doesn’t replay when you come back.'],
    ['fixed', 'Episode pictures', 'Episode pictures now match their episodes.'],
  ] },
  { v: '2.59.1', date: '2026-11-08', items: [
    ['new', 'MKCinema on iPhone and iPad', 'iPhone and iPad are now fully supported. Open app.mkcinema.app in Safari, tap Share, then Add to Home Screen, and MKCinema opens full screen like any other app. Most MKV files play right in the browser, no extra app needed.'],
    ['better', 'Easier to see on phones', 'Words, posters and episode cards are bigger on phones, and they grow to fit phones whose browser shows pages small. Settings › Appearance › Text size still makes them bigger or smaller.'],
  ] },
  { v: '2.59.0', date: '2026-11-08', items: [
    ['new', 'HEVC films on any computer', 'When your browser can’t play an HEVC (x265) film, MKCinema now plays it itself on your computer, up to 1080p, with HDR films shown in normal colour. Copies your browser plays by itself still come first, and if a computer can’t keep up, MKCinema moves to another copy on its own. You can turn it off in Settings › Playback.'],
  ] },
  { v: '2.58.0', date: '2026-11-08', items: [
    ['new', 'More films play with sound', 'MP4 and TS files with Dolby Digital, Dolby Digital Plus or DTS sound now play with sound in MKCinema’s own player, and TS files from TV recordings and Blu-ray backups play at all. If a film ever starts without sound, MKCinema now fixes it on your device by itself, or moves straight to a copy that plays with sound. Blu-ray picture subtitles show in MKV files, surround sound stays 5.1 when your speakers can play it, and Dolby Vision plays as Dolby Vision on Apple devices.'],
  ] },
  { v: '2.57.2', date: '2026-11-08', items: [
    ['better', 'Scrolling that lands cleanly', 'Rows of films and shows, the source list, episodes, cast and menus now come to rest on a whole item when you swipe, so nothing is left half cut off.'],
    ['new', 'Copy a source’s link', 'Press and hold any source (or right-click it) to copy its stream link or file name, for another player or a friend.'],
  ] },
  { v: '2.57.1', date: '2026-11-08', items: [
    ['better', 'Smoother episode opening', 'Opening an episode now shows its sheet together with the page, without a flash, and the still image fades in gently.'],
  ] },
  { v: '2.57.0', date: '2026-11-08', items: [
    ['new', 'MKV files play right here', 'MKV files now play in MKCinema’s own player on Safari, and films with Dolby Digital, Dolby Digital Plus, DTS or TrueHD sound no longer play silent in Chrome, Edge and Firefox. The sound is converted on your device and the picture is never touched, so it looks exactly as it should. You can switch the sound language from the player menu too. Turn it off in Settings › Playback.'],
  ] },
  { v: '2.56.1', date: '2026-11-08', items: [
    ['better', 'Clearer menu previews', 'Both menu layouts in Settings › Appearance, and in the first-run menu chooser, now light up gold, so you can see each one clearly before you pick.'],
  ] },
  { v: '2.56.0', date: '2026-11-08', items: [
    ['new', 'A better phone remote', 'The touchpad and buttons always fit on your phone now, with the extras in one tidy grid. Hold the touchpad, then slide to scrub through a film (slide down for finer steps). Set the swipe speed in the remote’s menu, and search by voice with the new Voice key.'],
    ['new', 'Meet Miko, your AI assistant', 'Tap Miko on the phone remote, then say or type what you want: “pause”, “back 30 seconds”, “subtitles off”, “next episode”, “how long is left?”, “who’s in this?”, “play Dune”, “films with Zendaya”. It works on every phone, free. If you like, add your own AI key in Miko’s settings to say anything in your own words. The key stays on your phone.'],
    ['new', 'Cast and details on your phone', 'Tap what’s on your TV in the phone remote to see its story, cast, crew, episodes and where to watch. Tap anyone for their life and whole filmography, then any title they made, as far as you like. Explore finds any film, show or person, and Show on TV, Trailer and Watchlist send it to the TV.'],
  ] },
  { v: '2.55.0', date: '2026-11-07', items: [
    ['better', 'A welcome tour in depth', 'The welcome tour now gives every feature its own screen, with a preview, how it works and where to find it. Skip the features to go straight to setting up, or Skip to leave the tour.'],
    ['new', 'Subtitles on smart glasses', 'Read the subtitles in your smart glasses (Brilliant Labs Frame, Even Realities G1 or G2, or Meta Ray-Ban Display), in step with the film. On the phone remote: Subtitles on this phone, then the glasses button (Meta glasses get a link to add in the Meta AI app). On a computer with Chrome or Edge: Player › More › Glasses.'],
    ['new', 'Sensory-friendly', 'Like a sensory-friendly cinema showing: sudden loud bangs are softened and flashing light is dimmed as it happens, all on your device. Player › Picture, or Settings › Playback.'],
    ['new', 'Party cameras', 'See each other in a watch party. Turn on your camera in the party panel, or use your phone as the TV’s camera: open the phone remote and tap Party camera. Video goes straight between your devices.'],
  ] },
  { v: '2.54.0', date: '2026-11-07', items: [
    ['new', 'TV player: Skip intro and Next episode', 'The Android TV player now shows Skip intro, Skip recap and Next episode, using the same times as the MKCinema player. Needs the TV app 1.9.0.'],
    ['new', 'TV player: styled anime subtitles', 'ASS/SSA subtitles keep their fonts, colours, positions and signs in the Android TV player. Settings › Playback.'],
    ['new', 'TV player: Dolby Vision on more TVs', 'Dolby Vision profile 7 files play their HDR10 picture on TVs without Dolby Vision instead of failing.'],
    ['better', 'TV player: Trakt and Simkl', 'Watching in the Android TV player now updates Trakt, Simkl, AniList and MyAnimeList, like the MKCinema player.'],
  ] },
  { v: '2.53.0', date: '2026-11-07', items: [
    ['new', 'Your stats', 'Your top films and shows, how much you’ve watched, when you watch, your genres and your longest streak, for this month, this year or all time. Save it as a picture to share. Library › Your stats.'],
  ] },
  { v: '2.52.0', date: '2026-11-07', items: [
    ['new', 'Catch up to the room', 'Joining a watch party late? Catch up from the start or ten minutes back at 1.5× with subtitles, and you rejoin the room by yourself when you reach them.'],
    ['new', 'Which cut is this?', 'The player tells you which cut of a film you’re watching, from its length and its release name. Player › Options.'],
    ['new', 'Shape of the film', 'A curve of how much is said, and how heated it gets, across the film. Tap it to jump. Player › Options.'],
    ['new', 'Ticket stubs', 'Every film you finish keeps a stub with the date, the seat and who you watched with. Save one as a picture. Settings › Playback.'],
    ['new', 'Film night', 'Seats take turns picking. The picker’s shortlist goes to a vote on your phones, or straight to a watch party.'],
  ] },
  { v: '2.51.0', date: '2026-11-07', items: [
    ['new', 'Your apps', 'Pick the streaming services you pay for in Settings › Home. A film on one of them gets a Watch on button that opens the app on Android, Android TV and Fire TV.'],
    ['new', 'Where to watch for everyone', 'Where to watch on title pages no longer needs your own TMDB key.'],
    ['new', 'Other ways to watch', 'When your addons find nothing, the title page offers your apps, the trailer, your media server and Live TV instead of an empty list.'],
    ['new', 'On your server', 'A Home row with the newest films and shows on your Plex, Jellyfin or Emby server. With no source addon installed, Home shows the ways to watch that need none.'],
    ['new', 'Every seat its own language', 'Each seat can keep its own subtitle and sound language. Settings › Subtitles, while that seat is in use.'],
    ['new', 'Your language on your phone', 'On the phone remote, Hear it in your language plays a dub from another source on your phone, in step with the TV, while the TV keeps its sound for the room.'],
    ['new', 'Watch-along', 'Record your own commentary over a film and share the file. It lines itself up with anyone’s copy using the dialogue. Player › Options.'],
    ['better', 'Clearer messages when a file is removed', 'When a service removes a file, MKCinema says so plainly and points to other ways to watch.'],
  ] },
  { v: '2.50.0', date: '2026-11-07', items: [
    ['better', 'Movies and Series, worth a tap', 'The Movies and Series tabs now open on rows to browse, from your other catalogs and genre by genre, with every title underneath. Pick a genre to jump straight to it.'],
    ['better', 'A rounder search', 'The search field is one rounded bar with the mic and Clear inside it.'],
    ['fixed', 'Settings and Account open again', 'The Settings and Account buttons in the top bar respond on every device.'],
    ['fixed', 'Whole lines in the banner', 'The featured description no longer cuts a line in half when your phone uses larger text.'],
    ['new', 'Family Helper', 'The person who set MKCinema up for you can now help from their phone, from anywhere: see what’s on the screen, turn subtitles on, fix the sound and send a message. You always see when they’re connected. Settings › Devices.'],
    ['new', 'Take it with you', 'Leaving the room? Tap Take it with you on the phone remote and the film carries on on your phone at the same line. Send it back to the TV the same way.'],
    ['new', 'MK Channel', 'Switch on and something is already playing. Channels made from your progress, your watchlist and your Home, plus Scenes. Settings › Playback.'],
    ['new', 'Learn mode', 'Tap any word in the subtitles to translate it, see the line translated underneath, pause after each line and keep a list of your words. Player › Options.'],
    ['new', 'Sound from another source', 'Keep the picture you like and play the sound of another release, such as a dub in your language. MKCinema keeps them in step. Phones and computers.'],
    ['better', 'Sleep timer stops at a good moment', 'It now waits for a pause in the dialogue, so it never cuts someone off mid-sentence.'],
    ['better', 'Subtitles when you go back', 'Going back a few seconds turns subtitles on for just the part you missed.'],
    ['new', 'Welcome tour sounds', 'Soft chimes as you move through the welcome tour, rising with each step. Turn them off with Interface sounds in Settings.'],
  ] },
  { v: '2.49.1', date: '2026-11-07', items: [

  ] },
  { v: '2.49.0', date: '2026-11-07', items: [
    ['better', 'Sources, side by side', 'Addons can now describe each source as data, so quality, HDR, sound, size and cache state look the same for every addon. Filter by HDR or Atmos, and sort by size.'],
    ['new', 'Scene times from addons', 'Addons can mark intros, recaps, credits and highlights right on a title or a file. The Skip buttons use them, and Peak Cinema starts on the highlights they mark.'],
  ] },
  { v: '2.48.0', date: '2026-11-07', items: [
    ['better', 'One title on the banner', 'The Home banner and title pages now pick art without the name printed on it, so a title never shows twice.'],
    ['new', 'Cast pages', 'Tap any actor, director or writer on a film or show to see their photo, life story and full filmography, then open any title from it. Back takes you to where you were.'],
    ['better', 'Who’s watching comes first', 'With more than one seat, MKCinema now opens straight on the seat picker, and Home loads once you pick. No more Home flashing up first.'],
    ['new', 'Addons can say more', 'An addon can now show a short notice on its card, a link to support its developer, and what changed in a new version. Results it can’t play show as a plain message instead of a video clip.'],
    ['new', 'Buttons from your addons', 'Addons can add their own buttons to a title, like “Add to my list” on their side. With your yes, they can also hear when one of their links fails, or tag and sort results for you.'],
    ['better', 'Paste a link again to update it', 'Pasting an addon you already have, with new settings, now updates it in place. Its spot in your list stays the same. Settings forms can fill in a debrid key you already saved, with one tap.'],
    ['new', 'Addon Lab', 'For addon makers: Addons › Addon Lab lists every addon request with its time and result, and replays any of them.'],
    ['better', 'Cleaner look everywhere', 'Text sizes, corners and icons are more consistent across MKCinema, with a clearer focus ring for keyboards. Tips and questions now show one at a time.'],
    ['new', 'More tab on phones', 'Phones get a More tab in the bottom bar, big screens use the full width, and browsers show a notice when you are offline.'],
  ] },
  { v: '2.47.0', date: '2026-11-07', items: [
    ['new', 'Five more languages', 'MKCinema now speaks Tamil, Telugu, Bengali, Malayalam and Samoan. Pick one in Settings › Appearance › Language.'],
    ['better', 'Plugins checked at launch', 'Gallery plugins are checked against the gallery each time MKCinema opens, and account sync and the companion server are tidier.'],
    ['better', 'Lighter Home', 'Home builds rows as you reach them and loads pictures at the size they are shown, so it opens faster and uses less data.'],
    ['better', 'Smoother, sturdier player', 'A keyboard-friendly seek bar (0-9, Home and End jump), streams that ride out short network drops, faster starts, real full screen on iPhone and seek previews for more streams.'],
  ] },
  { v: '2.46.5', date: '2026-11-07', items: [
    ['new', 'Sepia look', 'Sepia now has its own warm umber blacks and cream type.'],
    ['better', 'Your own theme colours', 'Colours picked in Make your own theme apply across the whole app again.'],
    ['better', 'Calmer player', 'The pointer hides with the controls, and Home rests behind the player.'],
  ] },
  { v: '2.46.4', date: '2026-11-07', items: [
    ['better', 'Faster start on phones', 'The featured banner shows up sooner and the first screen downloads less.'],
    ['better', 'Intro once a day', 'The opening animation plays on your first launch each day, so later launches go straight to Home. Change it in Settings.'],
  ] },
  { v: '2.46.3', date: '2026-11-07', items: [
    ['better', 'Simpler player', 'Menus that fit your phone either way round, a cleaner font, and only the sound options your source supports.'],
  ] },
  { v: '2.46.2', date: '2026-11-07', items: [
    ['better', 'Cleaner banner swipes', 'The next featured title slides in beside your finger, with no blink after the swipe.'],
  ] },
  { v: '2.46.1', date: '2026-11-07', items: [
    ['better', 'Smoother pages', 'No flashes or jumps when opening pages, switching chips or changing settings.'],
    ['better', 'Featured banner swipes like a card', 'It follows your finger and flies off, and short swipes spring back.'],
    ['better', 'Colour wheel', 'The colour wheel is centred on phones.'],
  ] },
  { v: '2.46.0', date: '2026-11-07', items: [
    ['new', 'Universe logos', 'Universes now show each franchise\u2019s own title logo, and network logos are bigger.'],
    ['new', 'Anime look switch', 'Turn the Anime look on or off in Settings, Appearance, or right on the Anime page.'],
    ['better', 'Sources that just play', 'While a film starts, MKCinema checks the next sources in the background. If one fails it switches straight to a source that works, and it stops with a clear message instead of trying forever.'],
    ['better', 'Tidier Top 10 rows', 'Top 10 numbers no longer overlap titles on phones.'],
  ] },
  { v: '2.45.0', date: '2026-11-07', items: [
    ['new', 'Ratings where you look', 'Ratings addons that used to add a row to the source list now show their scores on the film page and next to each episode.'],
    ['better', 'Clearer source problems', 'When an addon plays a short notice instead of the film, MKCinema says why and moves on to the next source.'],
    ['new', 'Addon settings, TV included', 'Addons that describe their settings can be set up right on the Addons screen, with the remote too.'],
  ] },
  { v: '2.44.0', date: '2026-11-06', items: [
    ['new', 'Ratings from your addons, everywhere', 'Rating addons can now put their scores on posters from any catalog, on film pages and next to each episode, instead of in the source list. MKCinema asks you first.'],
    ['new', 'Your watchlist in your addons', 'An addon can keep a copy of your watchlist so it shows up in its own lists, only if you allow it.'],
    ['better', 'Discover follows the addon', 'Wide and square catalogs keep their shape on Discover pages, and catalogs an addon keeps off Home stay off it.'],
  ] },
  { v: '2.43.0', date: '2026-11-07', items: [
    ['new', 'Sound modes', 'Clear voices and Night are back, in the player’s Audio tab under Volume. Original is always one tap away.'],
    ['new', 'More like this', 'Every film and series page now ends with similar titles.'],
    ['better', 'Next episode, faster', 'The next episode’s source is found a few minutes early, so it starts as soon as the last one ends.'],
    ['new', 'Scene skips from addons', 'Addons can now add intro, recap and credit times to the Skip button. Settings › Playback can also skip scenes an addon marks.'],
    ['better', 'Audio delay', 'A clearer control in the Audio tab for sound that runs ahead of the picture.'],
  ] },
  { v: '2.42.0', date: '2026-11-06', items: [
    ['better', 'Smoother switching', 'Switching lists, genres and seasons now flows: the new posters glide in instead of snapping, and Anime lists you have already opened come back instantly.'],
    ['better', 'A new welcome tour', 'Redesigned from the first screen to the last, with everything MKCinema does today. It fits your screen, so nothing scrolls, on a phone, a computer or a TV.'],
    ['better', 'Get started, rewritten', 'Pick the MKCinema player or any player app you like, install a few popular addons in one tap, and skip the debrid step if you do not use one. Used Stremio before? Its own tab imports everything or installs a whole list of addon links at once.'],
    ['new', 'Addon lists in Library', 'Show any list from your addons as its own Library tab. Open Library and press Add from addons.'],
    ['new', 'Addon looks', 'Addons can now choose how their rows look (wide, square or Top 10), add small badges to their posters and an info box to film pages, always in your theme. Turn it off per addon in Settings › Appearance.'],
    ['better', 'Square and wide rows', 'Addons that ask for square or wide pictures now get them, instead of tall posters.'],
  ] },
  { v: '2.41.0', date: '2026-11-06', items: [
    ['new', 'Find addons', 'Search the community addon list right from Addons and install most addons in one press. The list opens instantly and filters by streams, catalogs, subtitles, anime and more.'],
    ['better', 'Easier addon setup', 'Addons that need your settings now walk you through it in their own row: set it up, copy the link, press Paste and install. On a TV, scan a QR code to set it up on your phone.'],
    ['better', 'A simpler Addons screen', 'Find addons comes first, then a box for addon links and your addons. The stream proxy and local helpers moved under Advanced.'],
  ] },
  { v: '2.40.0', date: '2026-11-06', items: [
    ['better', 'Settings, redesigned', 'Every Settings page has a fresh look: a search box that finds any option, clearer groups, larger titles, and shorter explanations with More when you want the detail. Nothing moved and nothing was removed.'],
    ['new', 'Troubleshooting guide', 'Settings › Help now opens with quick fixes for no streams, buffering, sound, subtitles, addons, TV remotes and updates. Each fix has a button that takes you straight to the right setting.'],
    ['new', 'Terms of use and privacy, inside the app', 'Read the privacy policy and the new terms of use in Settings › About & licenses, on any device, TVs included.'],
  ] },
  { v: '2.39.0', date: '2026-11-06', items: [
    ['new', 'Subtitles in your language', 'No subtitles in your language? MKCinema now translates the best one it finds, line by line as you watch, and marks it Translated in the subtitle menu. Turn it off in Settings \u203a Subtitles.'],
    ['better', 'One tidy subtitle list', 'Subtitles from all your add-ons now arrive as one list without repeats. The ones made for your exact file come first, then the closest release.'],
  ] },
  { v: '2.38.2', date: '2026-11-06', items: [
    ['better', 'Side menu fits every window', 'The side menu now fits short and small windows: rows tighten up, and if there is still not enough room it scrolls instead of squeezing.'],
  ] },
  { v: '2.38.1', date: '2026-11-06', items: [
    ['better', 'Smoother remote in the welcome tour', 'On a TV, the remote now reaches every option in the welcome tour and always keeps a button highlighted.'],
  ] },
  { v: '2.38.0', date: '2026-11-06', items: [
    ['new', 'Signs & Songs with dubs', 'Watching an anime dub with subtitles on? The player now picks the file\u2019s Signs & Songs track, so you get on-screen text and lyrics without dialogue lines that don\u2019t match the dub. Turn it off in Settings \u203a Subtitles.'],
  ] },
  { v: '2.37.3', date: '2026-11-06', items: [
    ['better', 'Mouse scrolling everywhere', 'Season pickers, filters, tabs, cast and every other sideways list now have the arrows and click-and-drag too.'],
  ] },
  { v: '2.37.2', date: '2026-11-06', items: [
    ['better', 'Scroll rows with your mouse', 'Arrows appear at the ends of a row when you point at it, and you can click and drag a row sideways.'],
  ] },
  { v: '2.37.1', date: '2026-11-06', items: [
    ['new', 'Service notices', 'When something is being updated or fixed, a short note now shows at the top of the app and on the status page.'],
  ] },
  { v: '2.37.0', date: '2026-11-06', items: [
    ['better', 'Opens faster', 'MKCinema now starts straight from your device and only downloads an update when there is one.'],
    ['better', 'Smoother Home', 'Home and the player use less battery and memory, and missing posters no longer slow scrolling.'],
    ['better', 'Lighter sync', 'Watching a film no longer re-uploads your profile every few seconds, and changes from your other devices show up when you come back.'],
    ['fixed', 'Works offline', 'Network logos and Universes now show on Home even without a connection.'],
  ] },
  { v: '2.36.2', date: '2026-11-06', items: [
    ['fixed', 'Your addons stay put', 'Addons you installed, their order and the ones you switched off no longer reset when the app starts.'],
  ] },
  { v: '2.36.1', date: '2026-11-06', items: [
    ['better', 'Cleaner Universes row', 'The Universes row is just its name now, and the cards sit below “See all” on phones.'],
  ] },
  { v: '2.36.0', date: '2026-11-06', items: [
    ['new', 'Sharp upscaling', 'Videos smaller than your screen are sharpened and upscaled on your own graphics chip, so 720p and 1080p look crisper on big screens. Files that already match your screen play untouched. Player › Picture, or Settings › Playback. Off by default, not on TVs.'],
  ] },
  { v: '2.35.1', date: '2026-11-06', items: [
    ['better', 'Universes header on phones', 'The franchise cards no longer cover “See all”.'],
  ] },
  { v: '2.35.0', date: '2026-11-06', items: [
    ['new', 'Watch party on any version', 'Friends can each use their own source, even a different release or frame rate. MKCinema lines everyone up by the dialogue, and you can nudge it by hand.'],
    ['new', 'Find a line', 'Type words someone says and play from that moment. In the player (More) or on a film’s page.'],
    ['new', 'Subtitles on your phone', 'Everyone reads their own language on their own phone, in step with the TV. Scan the code from the player’s More tab.'],
    ['new', 'Last time…', 'Back after a few days? The last lines before you stopped show first. Only what you already saw.'],
    ['new', 'Notes at the moment', 'Leave a note at a scene. It pops up for the rest of the house at that moment, and you can share your notes with friends as a link.'],
    ['new', 'Couch match', 'Can’t decide? Everyone swipes on their phone and the first title you all like plays on the TV. On the Your Picks row, or Settings › Devices.'],
    ['new', 'Shows per day for kids', 'A kids seat can have a daily limit. It stops at the end of an episode, never mid-scene, and a grown-up PIN allows one more.'],
    ['new', 'Share this moment', 'A link that opens your friend’s MKCinema at the same line, on whatever source they have.'],
    ['better', 'Same line on any source', 'Resume and automatic source switching land on the line you left, even when the new source is a different version.'],
    ['better', 'Never miss a line', 'After a pause, playback picks up at the start of the sentence that was being spoken.'],
  ] },
  { v: '2.34.3', date: '2026-11-06', items: [
    ['better', 'Network logos pop', 'Bigger network logos that lift off the page.'],
    ['new', '142 universes', 'Universes now covers 142 franchises in 8 groups (superheroes, sci-fi, action, horror, animation, anime, comedy and more), with a See all page.'],
    ['better', 'Clearer banner buttons', 'Trailer, Details and Watchlist stand out from the artwork, and nothing shows above the top menu while you scroll.'],
  ] },
  { v: '2.34.0', date: '2026-11-06', items: [
    ['new', 'Universes', 'A new row on Home with 48 film universes: Marvel, DC, Star Wars, the Wizarding World, Middle-earth, Bond, Star Trek, horror classics and more. Open one to see every film in release order.'],
    ['new', 'Scores from other sites', 'TMDB, Rotten Tomatoes, Metacritic, Trakt and Letterboxd scores with their own icons, next to IMDb. Add a free MDBList key in Settings › Appearance › Scores.'],
    ['better', 'Floating network logos', 'The Networks row drops its boxes: each logo floats on its own.'],
  ] },
  { v: '2.33.0', date: '2026-11-06', items: [
    ['new', 'Download films on your TV', 'Coming in a TV app update: download films and episodes to the TV or to a USB drive, and see what fits. Watch them with no internet in Library › Downloads.'],
    ['new', 'Play your computer’s downloads on your TV', 'Coming in a Windows app update: Library › Downloads › Share with my TV, and your TV plays them over your home Wi-Fi.'],
    ['new', 'Slow internet mode', 'Smaller versions come first and the player loads further ahead, so it stops less. Settings › Playback.'],
  ] },
  { v: '2.32.1', date: '2026-11-06', items: [
    ['better', 'Tidier buttons on phones', 'On a phone held upright, Smart Play gets its own row and Trailer, Details and Watchlist sit evenly underneath, on Home and on every film page.'],
    ['better', 'Lighter and smoother', 'The app no longer downloads a large icon library on every start, and the network logos on Home stay still on phones to save battery.'],
  ] },
  { v: '2.32.0', date: '2026-11-06', items: [
    ['new', 'Text size', 'Make every word in the app bigger or smaller in Settings › Appearance › Font. Subtitles keep their own size.'],
    ['better', 'Fonts reach the menus', 'The font you pick now styles the top menu, the side menu and the phone menu too.'],
    ['fixed', 'Cleaner opening', 'The thin line that flashed across the MKCinema logo when the app opens is gone.'],
  ] },
  { v: '2.31.2', date: '2026-11-06', items: [
    ['better', 'Thanks, Eful97', "The Custom poster URL setting now credits Pictorium's creator, Eful97, who suggested it. Find it in Settings › Appearance › Posters."],
  ] },
  { v: '2.31.1', date: '2026-11-06', items: [
    ['better', 'A shorter welcome tour', 'Fewer, shorter pages, and Next always opens the next page at the top.'],
    ['better', 'Clearer player choice', '“Browser only mode” is now “Only sources that play here”, an option of the MKCinema player.'],
  ] },
  { v: '2.31.0', date: '2026-11-06', items: [
    ['new', 'Custom poster URL', 'Use posters from a poster service such as Pictorium by Eful97, who suggested it, with ratings, logos and badges built in. Paste its link in Settings › Appearance › Custom poster URL. Wide cards switch to landscape art automatically.'],
  ] },
  { v: '2.30.0', date: '2026-11-06', items: [
    ['new', 'Kitsune, now in HUD mode', 'The Anime page banner is a tactical anime HUD. Kitsune is new art that breathes and sways, a reticle ring and live telemetry sit behind her, and her dialogue box has a nameplate, a voice waveform and a new line every few seconds. It stays light on TVs.'],
  ] },
  { v: '2.29.0', date: '2026-11-06', items: [
    ['better', 'Anime look, refined', 'The zigzag borders are gone. Panels now have thin pink outlines with cut corners, small manga details and a soft halftone, and posters stay clean until you point at one.'],
  ] },
  { v: '2.28.3', date: '2026-11-06', items: [
    ['fixed', 'Clean anime logo on phones', 'The small Japanese line under the anime MK Cinema logo no longer looks doubled on phones.'],
  ] },
  { v: '2.28.2', date: '2026-11-06', items: [
    ['fixed', 'Steady title pages', 'Opening a film or show no longer flickers. The logo keeps its place from the first frame, and the backdrop and logo fade in instead of popping in.'],
  ] },
  { v: '2.28.1', date: '2026-11-06', items: [
    ['new', 'Free forever', 'MKCinema will never charge for anything. No paid plan, no premium tier and nothing locked, now or later. Ko-fi donations stay optional and never unlock a feature. The promise is in Settings › About.'],
  ] },
  { v: '2.28.0', date: '2026-11-06', items: [
    ['new', 'Arrange Home', 'Hide, move or rename any row on Home, addon catalogs included. Each seat keeps its own. Find it under the rows or in Settings › Home.'],
    ['new', 'Kids seats go by age rating', 'A kids seat now checks the title’s age rating where you live, so adult cartoons stay off it. Pick up to 6, 9 or 12 in Settings › Seats.'],
    ['new', 'Coming from Stremio?', 'Bring your addons, library and Continue watching over in one step from the welcome tour or Settings.'],
    ['new', 'What’s new', 'This card. It shows once after each update, and the full list lives in Settings › More.'],
  ] },
  { v: '2.27.2', date: '2026-11-06', items: [
    ['new', 'Samsung TVs (beta)', 'MKCinema runs on Samsung TVs from 2023 on through TizenBrew, with the remote’s Back and media keys working.'],
  ] },
  { v: '2.27.0', date: '2026-11-06', items: [
    ['new', 'Subtitles line up by themselves', 'A downloaded subtitle is matched to the film’s own timing, and Undo puts the old timing back.'],
    ['new', 'Manage add-ons from your phone', 'Scan the code on the TV’s Add-ons screen to paste links, switch add-ons on or off and reorder them.'],
    ['new', 'Pick a font', 'Nine reading fonts and nine bold heading fonts in Settings › Appearance.'],
    ['better', 'Glass side menu', 'A faint smoked-glass menu and a new logo on computers.'],
    ['fixed', 'Continue watching', 'Tapping a film in progress no longer plays its trailer when no source could start. It opens the film’s sources instead.'],
  ] },
  { v: '2.26.0', date: '2026-11-06', items: [
    ['new', 'Pick your player first', 'The welcome tour asks whether to play in MKCinema or in another app, and how to show only sources that play here.'],
  ] },
  { v: '2.25.1', date: '2026-11-06', items: [
    ['fixed', 'Audio menu', 'Night Mode presets are gone because they could freeze the player, and the Audio language list shows straight away.'],
  ] },
  { v: '2.25.0', date: '2026-11-06', items: [
    ['new', 'Sports', 'Live games and channels from your own addons, sorted by sport and league.'],
  ] },
  { v: '2.24.1', date: '2026-11-06', items: [
    ['fixed', 'iPhone and iPad', 'Streams play in Safari on iPhone and iPad.'],
  ] },
  { v: '2.24.0', date: '2026-11-06', items: [
    ['better', 'Watch party voice', 'Voices get their own volume, the film dips while people talk, and you can hear the party on your phone.'],
  ] },
  { v: '2.23.0', date: '2026-11-06', items: [
    ['new', 'Smallest file and preferred audio language', 'Two new source rules in Settings › Streams.'],
    ['better', 'Where to watch', 'One tidy dropdown instead of a row of logos.'],
  ] },
  { v: '2.22.0', date: '2026-11-05', items: [
    ['new', 'Anime look, comic edition', 'A redrawn Miko and a layered night city.'],
  ] },
  { v: '2.21.1', date: '2026-11-05', items: [
    ['fixed', 'Phones and seats', 'The phone side menu closes Settings properly, and every seat can be renamed from Who’s watching.'],
  ] },
  { v: '2.20.0', date: '2026-11-05', items: [
    ['new', 'The player, rebuilt', 'A fixed seek bar, options in tabs, volume up to 200 %, Listen on phone, picture adjustments and phone gestures.'],
  ] },
];
const WhatsNew = {
  KEY: 'seenVer', OFF: 'whatsNewOff',
  newer: (a, b) => (typeof Updater !== 'undefined' ? Updater.newer(a, b) : String(a) > String(b)),
  KINDS: { new: ['sparkles', 'New'], better: ['trending-up', 'Improved'], fixed: ['wrench', 'Fixed'] },
  since(prev) { return RELEASES.filter((r) => this.newer(r.v, prev) && !this.newer(r.v, APP_VERSION)); },
  when(d) { try { return new Date(`${d}T12:00:00Z`).toLocaleDateString(appLocale(), { day: 'numeric', month: 'long', year: 'numeric' }); } catch (e) { return d; } },
  list(rels) {
    return rels.map((r) => `<section class="wn-rel"><div class="wn-v"><b>${esc(r.v)}</b><small>${esc(this.when(r.date))}</small></div><ul class="wn-items">${r.items.map(([k, t, d]) => {
      const [ic, label] = this.KINDS[k] || this.KINDS.new;
      return `<li class="wn-${esc(k)}"><span class="wn-tag"><i data-lucide="${ic}"></i>${label}</span><div><b>${esc(t)}</b><small>${esc(d)}</small></div></li>`;
    }).join('')}</ul></section>`).join('');
  },
  open(prev) {
    const all = this.since(prev || '0'); if (!all.length) return;
    const shown = all.slice(0, 3), more = all.length - shown.length;
    const el = X8.layer('whatsNew', { label: 'What’s new', icon: 'sparkles', eyebrow: 'Updated' });
    el.querySelector('.x8-modal').classList.add('wn-modal');
    const b = X8.body('whatsNew');
    b.innerHTML = `<h2 class="x8-h">What’s new in MKCinema ${esc(APP_VERSION)}</h2>${this.list(shown)}
      ${more > 0 ? `<p class="tour-note">${more === 1 ? 'One more update since you last opened MKCinema.' : `${more} more updates since you last opened MKCinema.`}</p>` : ''}
      <div class="inrow wn-foot"><button class="btn btn-ghost btn-sm" type="button" data-nav data-wn-all><i data-lucide="list"></i>All updates</button><button class="btn btn-prime btn-sm" type="button" data-nav data-x8close><i data-lucide="check"></i>Got it</button></div>`;
    icons();
    $('[data-wn-all]', b).onclick = () => { X8.close('whatsNew'); openSettings('whatsnew'); };
    X8.open('whatsNew');
    if (IS_TV) setTimeout(() => { const f = $('#whatsNew .wn-foot [data-x8close]'); if (f) Nav.focus(f, true); }, 60);
  },
  /* waits for a quiet moment, like the other first-run cards */
  later(prev) {
    let n = 0;
    const wait = () => setTimeout(() => {
      const busy = (window.MKCalm ? MKCalm.busy() : document.body.classList.contains('intro-on')) || document.body.classList.contains('layer-open') || !$('#player').hidden || [...MENU_LAYERS, 'tour'].some((x) => $(`#${x}`) && !$(`#${x}`).hidden) || $('.focus-ask, .sup-ask');
      if (!busy) this.open(prev); else if (n++ < 120) wait();
    }, n ? 1500 : 2500);
    wait();
  },
  section() {
    return { id: 'whatsnew', icon: 'sparkles', label: 'What’s new', intro: `You’re on MKCinema ${APP_VERSION}. Every update in the last few days, newest first. The full history is in CHANGELOG.md on GitHub.`, rows: () => [
      { key: 'wnCard', label: 'Show what’s new after an update', help: 'One card, once per update, the first time MKCinema opens on the new version.', type: 'toggle', get: () => !Store.raw.get(this.OFF, false), set: (v) => Store.raw.set(this.OFF, !v) },
      { html: () => { /* 3.5.4 newest first, older on request */ const all = RELEASES.filter((r) => !this.newer(r.v, APP_VERSION)); this.rest = all.slice(12); return `<div class="wn-all">${this.list(all.slice(0, 12))}</div>${this.rest.length ? '<div class="inrow wn-more"><button class="btn btn-ghost btn-sm" type="button" data-nav data-wn-more><i data-lucide="history"></i>Older updates</button></div>' : ''}`; } },
      { html: () => '<p class="tour-note"><a class="u" href="https://github.com/itbelikethatbruh/MKCinema/blob/main/CHANGELOG.md" target="_blank" rel="noopener">Full changelog on GitHub</a> · <a class="u" href="https://github.com/itbelikethatbruh/mkcinema/issues/new/choose" target="_blank" rel="noopener">Report a problem</a></p>' },
    ] };
  },
  more(btn) { const box = btn.closest('.set-body, #setBody, body').querySelector('.wn-all'); const next = (this.rest || []).splice(0, 25); if (box && next.length) { box.insertAdjacentHTML('beforeend', this.list(next)); icons(); } if (!(this.rest || []).length) { const w = btn.closest('.wn-more'); const f = w && w.nextElementSibling && w.nextElementSibling.querySelector('a, button'); if (IS_TV && f && typeof Nav !== 'undefined') Nav.focus(f, true); (w || btn).remove(); } },
  init() {
    if (!this.moreOn) { this.moreOn = true; document.addEventListener('click', (e) => { const m = e.target.closest && e.target.closest('[data-wn-more]'); if (m) { e.preventDefault(); this.more(m); } }); }
    if (!SECTIONS.some((s) => s.id === 'whatsnew')) {
      const at = SECTIONS.findIndex((s) => s.id === 'about');
      SECTIONS.splice(at < 0 ? SECTIONS.length : at, 0, this.section());
      const g = SET_GROUPS.find(([n]) => n === 'More'); if (g && !g[1].includes('whatsnew')) { const i = g[1].indexOf('about'); g[1].splice(i < 0 ? g[1].length : i, 0, 'whatsnew'); }
      SET_BLURB.whatsnew = 'Updates, new features and fixes';
    }
    COMMANDS.push({ label: 'What’s new in MKCinema', icon: 'sparkles', run: () => openSettings('whatsnew') });
    let prev = Store.raw.get(this.KEY, '');
    // someone who set MKCinema up before this card existed sees the newest release once; a first visit sees nothing
    if (!prev) prev = Store.get('toured', false) ? (RELEASES[1] && RELEASES[1].v) || '' : APP_VERSION;
    Store.raw.set(this.KEY, APP_VERSION);
    if (!this.newer(APP_VERSION, prev) || Store.raw.get(this.OFF, false)) return;
    this.later(prev);
  },
};
try { WhatsNew.init(); } catch (e) { console.warn('What’s new:', e); }
