# ZipName Lab

Compare two interpretations of a ZIP filename, pick the readable one per entry, and save a UTF-8 copy. A single offline HTML file and a Node CLI share the same code. No dependencies.

[**Fix names for Windows**](https://weiwwwwww.github.io/zip-name-lab/#en/windows) · [Mixed-language demo](https://weiwwwwww.github.io/zip-name-lab/#en) · [Download the offline HTML](https://github.com/weiwwwwww/zip-name-lab/releases/latest/download/zip-name-lab.html) · [中文说明](README.zh-CN.md) · [日本語](README.ja.md)

![ZipName Lab showing GB18030 for a Chinese filename and Shift_JIS for a Japanese filename](assets/preview-en.png)

## When a ZIP won't extract on Windows

[Try six files](https://weiwwwwww.github.io/zip-name-lab/#en/windows). One is `Trip/15:40.txt`. Another is already called `Trip/15-40.txt`. A blind replacement would give them the same name. The preview keeps the second path intact and calls the first one `Trip/15-40 (2).txt`.

[![Side-by-side preview of the four renamed paths and two unchanged files](assets/windows-en.png)](https://weiwwwwww.github.io/zip-name-lab/#en/windows)

1. Select your ZIP. Resolve any legacy encodings first. An eligible archive offers **Preview renames** once all entries can be decoded.
2. Check the old and new names. On a large list, filter by either name or show only the changes. You can return to the original names to adjust your choices.
3. **Save Windows copy** writes all entries, including those outside the filter. The optional JSON list contains the changed names and their entry numbers. Keep that list private.

The preview uses common [Windows naming rules](https://learn.microsoft.com/en-us/windows/win32/fileio/naming-a-file). It replaces colons with hyphens and other unsupported punctuation with underscores, removes trailing dots and spaces and prefixes reserved names with `_`. It reserves existing names first and adds numbers for remaining conflicts. Renaming a folder also updates the paths of its children. Case and Unicode comparisons are conservative.

It leaves file contents alone. Links inside files can still refer to old names. Total path length depends on the destination and extractor. Absolute paths, drive prefixes, dot segments, control characters and ambiguous duplicate directory entries stay blocked. Windows preview does not truncate names over 255 UTF-16 units per component.

```sh
node cli.mjs --windows-sample --windows
node cli.mjs photos.zip --windows
node cli.mjs photos.zip --windows -o share.zip
```

For changed entries the JSON lines include `original` alongside the proposed `name`. Omit `--windows` for the normal encoding workflow.

## The case that makes this useful

A colleague sends one ZIP from a Windows workflow. Some names look right with GBK, others with Shift_JIS. A single archive-wide setting can turn one readable name into another broken one. Even a strict decoder can accept both readings.

| Original filename bytes, in hex | Choose | Preview |
| --- | --- | --- |
| `d7cac1cf2fb4bac8d5c7e5b5a52e747874` | GB18030 | 资料/春日清单.txt |
| `955c8e862f82a482dd2e747874` | Shift_JIS | 表紙/うみ.txt |

The second path starts with `95 5c`, the Shift_JIS bytes for 表. Splitting on the second byte as if it were a Windows separator would damage the filename. The tool decodes the entire name first.

1. Open the demo and click **Get original ZIP**. Drop it back onto the page to try it without the example picks.
2. Click the readable filename on each row. For a uniform archive, apply one encoding to every unmarked entry, then adjust individual rows.
3. Save a new ZIP. Check the names and open the files before setting your original aside.

The demo is generated in the browser from three small, fictional text files. To work offline, download the HTML from Releases and open it directly. File processing uses local Blob slices. The application makes no upload or analytics requests. Only the hosted page request and links you deliberately follow contact the web.

## Try a 72-file repair in two batches

Select **Try 72 files**. The archive contains two folders, each longer than one page. Both encodings produce plausible characters for some of the names.

1. Choose the **资料/** search shortcut. Check the match count of 36 and the names in A. Hit **Fill 36** next to GB18030.
2. Choose **Clear filters**. The 36 filenames you just picked stay selected. Check **表紙/** in B, then fill the remaining 36 with Shift_JIS.
3. Try **Undo** and **Redo**. A single click rolls back or restores the whole batch. Save when the entire archive is ready.

Search looks for text anywhere in the two previews and in existing selections. Folder shortcuts fill this search box. Check the match count because similar names in other paths can match. Fill spans every matched page and skips previous choices, locked entries and invalid previews. Use a row to change just one pick. Even a hidden conflict blocks saving. History stays in memory for this archive only, up to 50 actions or 60,000 changed rows.

For dense archives of at least 128 entries, the browser can read the compressed region into a single window of up to 16 MiB. This avoids thousands of small reads. Other archives still use slices for each compressed file. Neither path inflates the contents.

The interface follows your browser's preferred language. Use the language menu to switch between English, Chinese and Japanese.

## Terminal

Use Node.js 22.17 or newer. Clone this repository and run the commands in its root. No package install or build step is needed.

```sh
node cli.mjs --sample -e gb18030 --pick 2=shift_jis -o example-utf8.zip
node cli.mjs example-utf8.zip
```

To inspect your own ZIP, first omit the output path. Each line contains the entry's 1-based index in the central directory and possible names. Pick entries by index, even when two names look alike.

```sh
node cli.mjs received.zip
node cli.mjs received.zip -e gb18030 --pick 2=shift_jis -o readable.zip
```

Exit codes are `0` for success, `1` for an I/O or format error and `2` for unresolved names. The CLI refuses to replace an existing output. Available decoders are `utf-8`, `gb18030` (includes GBK), `shift_jis`, `big5`, `euc-kr`, `cp437` and `windows-1252`.

## What changes

- Rewrites names and entry comments in UTF-8, sets bit 11 in both headers and updates lengths and offsets. Replaces Info-ZIP Unicode name/comment fields with native UTF-8. Keeps other supported extra fields and the archive-level comment bytes.
- Respects explicitly marked UTF-8, CRC-matched Unicode metadata and ASCII. Unmarked non-ASCII entries require a choice. A name and its legacy comment use the same choice.
- Copies each compressed body and data descriptor as a byte range. No extraction or recompression. A readable name cannot confirm that the compressed contents are valid.
- Stops on conflicting paths, mismatched headers and unsupported formats. The checks are deliberately conservative across platforms. Verify that the output fits the filesystem and editor you use.

## Limits

Ordinary, single-volume ZIPs, Store or Deflate, below 4 GiB. At most 20,000 entries, 32 MiB of central-directory data, 32 MiB of retained local extras and 8 MiB of names plus entry comments on input and output. Limit of 120,000 path nodes and 256 components per path. Available browser memory can impose lower limits. No ZIP64, encrypted archives, symbolic links, self-extracting archives, or unusual header layouts. Some native decoders differ for rare characters. Already lost filename bytes and text inside files cannot be recovered by this tool.

## Reproduce the checks

```sh
node --test test/*.test.mjs
node build.mjs
```

The build produces `docs/index.html` using only Node built-ins. The tests include mixed encodings, UTF-8 and Unicode extras, DEFLATE streams, optional data descriptors, duplicate paths, and a second conversion of the output. For optional UI checks, provide `playwright-core` with Chrome installed and run `node test/browser.mjs chrome`. Supported test channels also include `msedge` and `webkit`. Run `node test/batch-browser.mjs chrome` for the 72-file workflow. The Windows preview test runs with `node test/windows-browser.mjs chrome`. It checks both the ZIP and JSON downloads in three languages.

[ZIP format specification](https://pkware.cachefly.net/webdocs/casestudies/APPNOTE.TXT) · [Web encoding standard](https://encoding.spec.whatwg.org/)

If a name is still wrong, please open an issue with your operating system, the archive producer, and a made-up example. Please keep private archives and screenshots of sensitive filenames off the public issue tracker.
