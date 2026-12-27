To rotate videos use

```
cd D:\Downloads\Image-ExifTool-13.36
exiftool -rotation=270 FILE.mp4
```

https://image.online-convert.com/convert/mp4-to-jpg

# Website

This website is built using [Docusaurus](https://docusaurus.io/), a modern static website generator.

### Installation

```
$ yarn
```

### Local Development

```
$ yarn start
```

This command starts a local development server and opens up a browser window. Most changes are reflected live without having to restart the server.

### Build

```
$ yarn build
```

This command generates static content into the `build` directory and can be served using any static contents hosting service.

### Deployment

Using SSH:

```
$ USE_SSH=true yarn deploy
```

Not using SSH:

```
$ GIT_USER=<Your GitHub username> yarn deploy
```

If you are using GitHub pages for hosting, this command is a convenient way to build the website and push to the `gh-pages` branch.

### Pages left out of search

These pages carry a `noindex` tag and stay out of the sitemap: `/blog`, `/goals`, `/years`, `/podcasts`, `/653-timberfalls-for-rent`, `/vsaas`, `/office/credits` and `/office-next/credits`.

`static/robots.txt` allows them on purpose, because a crawler must fetch a page to see its `noindex`. After search engines drop them, `robots.txt` can disallow them. Keep `/vsaas` allowed then: the link preview of LinkedIn obeys `robots.txt`.

`npm run check:build` checks both offices and their credits pages. `/office` and `/office-next` must be in the sitemap. Each needs its own canonical address, title, description and share picture.

### Share pictures

`scripts/og-cards.mjs` makes the pictures in `static/img/og/` that a shared link shows. Each picture uses only parts of this site. The script needs Chrome.

```
$ npm i --no-save playwright-core
$ node scripts/og-cards.mjs office-next
```

- Name the cards that you want. Without a name the script makes all of them.
- `PLAYWRIGHT_CORE` is the `file://` address of the `index.mjs` of a playwright-core in another folder. `CHROME_PATH` is another browser.
- The card `office` shows the baked room of `/office`, from `design/office/v2/gate_screens.mjs`. The card `office-next` shows a poster picture of the flyable office. Make a card again when its picture changes.
