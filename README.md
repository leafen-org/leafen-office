<p align="center"><img src="assets/icon.png" alt="Leafen Office" width="112"></p>

<h1 align="center">Leafen Office</h1>

<p align="center"><b>The open-source Google Docs alternative.</b><br>
Made to take your Word, Excel and PowerPoint files just as they are.</p>

<p align="center"><sub>Version 0.11.1 · comes with Leafen 1.0.2</sub></p>

<p align="center">
  <a href="https://leafen.org"><b>Download</b></a> ·
  <a href="#get-started">Get started</a> ·
  <a href="https://github.com/leafen-org/leafen/blob/main/docs/guide/office.md">Guide</a>
</p>

<p align="center"><img src="assets/tour.webp" alt="The office in use: a number changed in an Excel budget and its totals following, a sentence added to a Word document, the slides of a PowerPoint presentation, and a line filled in on a Hangul approval form" width="800"></p>

## Why Leafen Office?

📝 **You already know how to use it.**<br>
Documents, spreadsheets and slides, with comments and suggestions beside them.

🔓 **No paid plan.**<br>
Every feature is free and open source.

📄 **Nothing is converted.**<br>
Word, Excel and PowerPoint files open in the browser and save in their own formats, so the file you edit is still the file other programs open.

⏪ **You can always go back.**<br>
Every file has its version history, and the file as it was before its first edit here is kept for good.

🏠 **Your files stay in your hands.**<br>
They are kept in [Leafen Drive](https://github.com/leafen-org/leafen-drive), on a computer or a server of your own.

## Get started

Leafen Office comes with Leafen, which signs people in and keeps their data. Get the desktop app from [leafen.org](https://leafen.org), or run a server with Docker:

```sh
curl -fsSLO https://raw.githubusercontent.com/leafen-org/leafen/main/compose.yaml
docker compose up -d
docker compose exec leafen leafen setup link
```

The last line prints the address to open. Press **Office** on the start screen, then **Turn on**. Drive comes on with it, since the files are kept there. More is in the [install guide](https://github.com/leafen-org/leafen/blob/main/docs/install.md).

## What is Leafen?

<p align="center"><picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/whole-work-dark.webp">
  <img src="assets/whole-work-light.webp" alt="Leafen at the top, and its apps below it: Pages, Messenger, Drive, Office, File Collection, Team Quiz, Approvals and Daily Briefing. Under them, faint, five being made: Calendar, Booking, Monitoring, Web Alerts and Signage" width="760">
</picture></p>

Every kind of app, in one place you run yourself: notes, chat, files and documents. One account opens them all, for you alone or for a whole company. Your AI agents work in them too, and every feature is free.

<p align="center">
  <a href="https://github.com/leafen-org/leafen">Pages</a> ·
  <a href="https://github.com/leafen-org/leafen-messenger">Messenger</a> ·
  <a href="https://github.com/leafen-org/leafen-drive">Drive</a> ·
  <b>Office</b> ·
  <a href="https://github.com/leafen-org/apps"><b>All the apps</b></a><br>
  <sub>A new server starts with Pages. Turn on the others from its start screen. The faint ones are being made.</sub>
</p>

## See it in use

### Edit an Excel file as it is

Open an `.xlsx` from the drive and change a number. The totals and the chart follow, and it saves to the same file.

<p align="center"><img src="assets/sheet.webp" alt="Order sheet.xlsx opens from the drive, an ordered number changes from 80 to 210, and its total, the grand total and a bar chart follow" width="800"></p>

### Comments and suggestions in Word files

Answer a comment beside the page, and accept or reject what others suggest.

<p align="center"><img src="assets/doc.webp" alt="In a Word document, a colleague's comment gets a reply and her suggested change of a word is accepted into the text" width="800"></p>

### Slides to work on and to show

Change a slide, then start the slideshow from the same window. What you save is still a `.pptx`.

<p align="center"><img src="assets/slides.webp" alt="The title of a slide is rewritten, the slideshow starts full screen from the same window, and the next slide shows four products" width="800"></p>

### Hangul files, edited in place

`.hwp` and `.hwpx`, the formats many Korean offices write in, open, edit and save like the others.

<p align="center"><img src="assets/hangul.webp" alt="Request for approval.hwpx opens from the drive, and the team, the writer and the subject are filled in on the form" width="800"></p>

## What it does

- **Comments, suggestions and approvals.** Once everyone asked has approved a file, it is locked.
- **Version history.** Name a version, see what changed, or go back. The file as it was before its first edit here is kept for good.
- **Compare two documents.** The differences come as suggested changes.
- **Slideshows,** with questions from the audience.
- **Publish to the web.** A file gets an address anyone can read, and the code to embed it.
- **Files with a password** open and save with the same password.
- **58 languages** for the menus.

## The engines inside

The editing itself is done by other people's open source, and we are grateful for it: [WordCraft](https://github.com/storytold/wordcraft), [GridCraft](https://github.com/storytold/gridcraft) and [DeckCraft](https://github.com/storytold/deckcraft) for Word, Excel and PowerPoint files, and [rhwp](https://github.com/edwardkim/rhwp) for Hangul files. Leafen Office puts the head, the menus, comments, versions and sharing around them.

The files are kept in [Leafen Drive](https://github.com/leafen-org/leafen-drive), so the office always comes with it. A Word, Excel, PowerPoint or Hangul file on one of Leafen's pages opens in the same editors.

## What it doesn't do

- **One person edits a file at a time.** Others read it, comment, and are told when it is free.
- **No AI is built in.** Connect the agent you already use.

What works differently from Google Docs, Sheets and Slides on purpose, and why, is in [Differences](https://github.com/leafen-org/leafen/blob/main/docs/guide/differences-from-google-workspace.md).

## Questions

<details>
<summary>Can two people edit a file at the same time?</summary>

Not yet. One person edits, and the others read it, see who is editing, comment beside it, and are told when it is free. Editing together comes when the editors inside have it.

</details>

<details>
<summary>Does a file I edit here still open in Word or Excel?</summary>

Yes. It is saved in its own format, never converted. If one looks different there, that is a defect: [tell us](https://github.com/leafen-org/leafen/issues).

</details>

<details>
<summary>Can I bring files from Google Docs?</summary>

Yes. Download them from Google as Word, Excel or PowerPoint files, or all at once with Google Takeout, and put them in the drive.

</details>

<details>
<summary>What if I don't have the fonts?</summary>

Calibri, Cambria, Arial, Times New Roman and Courier New are drawn in faces of the same width, so lines break where they do in Office.

</details>

## Report a problem

Tell us in [Leafen's issues](https://github.com/leafen-org/leafen/issues): the office's are kept there too. The agent you use can [write the report with you](https://github.com/leafen-org/leafen/blob/main/docs/bug-reports.md).

## Work on it

Leafen Office is built inside [Leafen](https://github.com/leafen-org/leafen), as part of the one program Leafen is. You need git, Go 1.27 and Node.js 22.12 or later. Get Leafen, and its `scripts/apps.sh` puts this repository in the folder `leafen-office/` there:

```sh
git clone https://github.com/leafen-org/leafen.git
cd leafen
sh scripts/apps.sh
```

Change it in that folder, and build it from Leafen's top folder:

```sh
npm --prefix web ci --ignore-scripts
npm --prefix leafen-office/office-web ci --ignore-scripts
npm --prefix leafen-office/office-web run build
go vet leafen.org/leafen/leafen-office/...
```

- `office-web/`: the screens, in React
- `office-editor/`: the engines for Word, Excel and PowerPoint files
- `hwp-viewer/`: the engine for Hangul files
- `contracts/`: what the server and the screens say to each other, which both sides' types are generated from

What the apps share is in Leafen: `shared-web/` for the screens and `internal/` for the server. Building the whole program, committing a change here, and which commit of this repository goes with which Leafen are in Leafen's [development guide](https://github.com/leafen-org/leafen/blob/main/docs/development.md#the-messenger-the-drive-and-the-office); how to send a change is in its [contributing guide](https://github.com/leafen-org/leafen/blob/main/CONTRIBUTING.md).

## License

Leafen Office is [AGPL-3.0-only](https://github.com/leafen-org/leafen-office/blob/main/LICENSE), as Leafen is. The connection contracts (`contracts/`) are Apache-2.0, and [NOTICE](https://github.com/leafen-org/leafen-office/blob/main/NOTICE) lists what is others' work.

<sub>Google Docs, Google Sheets, Google Slides, Word, Excel and PowerPoint are products we respect. The first three are trademarks of Google LLC, the others of Microsoft Corporation. Leafen Office is part of an independent open source project with no affiliation with, sponsorship by or endorsement from their owners; the names are used only to describe the way of working Leafen Office carries on. The people and the company in the pictures are made up.</sub>
