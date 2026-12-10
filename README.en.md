# IELTS Writing Lab

[简体中文](README.md) · [Live Web Preview](https://wujiaqi2005love-byte.github.io/ielts-writing-lab/) · [Development guide](docs/development.md)

A local-first writing coach for Academic Task 1, General Training Task 1, and Task 2. The interface is in Simplified Chinese. English examples and source texts are preserved.

## Live web preview (no download)

Open the **[interactive web preview](https://wujiaqi2005love-byte.github.io/ielts-writing-lab/)** to explore how IELTS Writing Lab works right in your browser before downloading:

- Walk through the built-in quick tour covering **Lesson Analysis**, **Guided Writing templates**, **Writing Studio**, and **4-criteria Grading Reports**.
- Try **Learning Memory** (cross-essay recurring error tracking), the **Writing Materials Library**, and the **3D Day/Night World News Globe** with browser speech playback.
- Everything in the preview runs client-side in your browser with sample data and no API key required. Download the desktop release below to connect your own model endpoints, live RSS feeds, and local SQLite persistence.

## Windows & macOS downloads

Download the ready-to-run package for your platform from the [latest release](https://github.com/wujiaqi2005love-byte/ielts-writing-lab/releases/latest) (runtime included; no Python or Node.js installation needed):

- **Windows x64**: Download `IELTS-Writing-Lab-Windows-x64.zip`, extract the full folder, and double-click `IELTS-Writing-Lab.exe`.
- **macOS (Apple Silicon · M1/M2/M3/M4)**: Download `IELTS-Writing-Lab-macOS-arm64.dmg`, drag `IELTS Writing Lab.app` to `Applications`, and launch it. On first launch, if Gatekeeper blocks the unsigned app, click **Open Anyway** in **System Settings → Privacy & Security** (or run `xattr -cr "/Applications/IELTS Writing Lab.app"`).

## Run from source on Windows

Install [Python 3.11+](https://www.python.org/downloads/) and [Node.js 24 LTS](https://nodejs.org/), then double-click `Start.bat`. The first build downloads dependencies. Open [http://127.0.0.1:8765](http://127.0.0.1:8765) and leave the launch window open. Press Ctrl+C to stop. Use `Start.bat -Port 8766` to select another port.

The home page can load a sample prompt and reference, or a sample draft for grading. Demo reports use fixed content and require no API key.

## Docker

Run `docker compose up -d --build` and open the same URL. The service binds to loopback on the host and uses a named volume for SQLite. Run `docker compose down` to stop. Use `host.docker.internal` for a compatible model server accessible on the Docker host.

## Bring your own key

In Settings, browse or search the provider directory, enter your API key, and fetch the model list. Assign a text model and optionally a vision model for the same endpoint. You can use a preset or enter IDs manually. Apply the configuration to enable it. The app uses `/models` for discovery and `/chat/completions` for inference. Test text and vision requests separately.

OpenAI, DeepSeek, Kimi, Xiaomi MiMo, OpenRouter, Ollama, LM Studio, and custom OpenAI-compatible endpoints are available as configuration options. Image input requires an endpoint and model that accept Chat Completions image parts. Native Anthropic, Gemini, and Azure-specific API formats are outside this MVP.

## Listening practice, vocabulary and focus timer

The desktop packages open in their own window. Windows requires Microsoft Edge WebView2 Runtime, and macOS uses the system WebKit. Practice A2–C1 dictation and Chinese-to-English translation with levelled samples or passages adapted from live news using your text model. Save selected words from any page to the shared vocabulary and review them at spaced intervals. Use the top-bar timer for 25-minute focus and 5-minute break sessions.

## Study appearance

Change the writing goal on the home page or in a writing form. It is autosaved with the draft. The Study Background control offers nine AI-generated landmark illustrations, a plain background, and a local JPG, PNG, or WebP upload. The image is resized and saved in the current browser without being sent to an API.

The lesson workflow separates importing, reviewing the source, and reading the report. Report chapters cover prompt and position, paragraphs and sentences, vocabulary and exercises, and essay comparison and review.

## Features

- Upload multiple question and reference screenshots in page order and verify editable transcriptions before applying them.
- Study the question, pitfalls, paragraph logic, source sentences, reusable vocabulary, and reference exercises with answer keys.
- Write in study, practice, or exam mode with autosave, word count, a timer, and plain-text export.
- Review an estimated band range, four rubric scores, verbatim evidence, sentence feedback, and a revised draft.
- Review recurring mistakes across distinct essays in Learning Memory, with source examples, practice guidance, and links to the original reports. The latest report replaces earlier assessments of the same essay in the summary. Existing local reports are included.

The current release uses one active draft, one local user, and one provider per request. It has no streaming, multi-pass grading, editable argument graph, spaced repetition, draft version list, dark theme, accounts, or cross-device sync.

## World news lab and usage

Rotate, zoom, or search the globe and open current English news by country. The day/night overlay follows the current time. The app uses public feeds and publisher-limited search results from the past seven days. It keeps publisher links, source names, and timestamps. A configured model can rank real headlines, generate a bilingual learning brief, or translate the original passage you paste. Browser speech, compatible speech endpoints, and MiMo preset voices are supported.

In Model Settings, view a daily ledger and query supported account APIs. DeepSeek reports wallet balances. MiMo reports wallet balances and daily consumption or subscription credits. OpenRouter reports the current key's allowance and usage. The app shows returned costs when available and supports manually entered rates for local estimates. Coverage begins with this release.

## Guided writing

Open Guided Writing from the sidebar or writing studio and choose an essay, report, or letter structure. Choose a sentence starter, develop your own position, and request suggestions for individual fields using your configured model. Insert an example, preview the assembled text, export it, or send the autosaved draft to the studio for revision and grading.

## Writing materials library

Open Find News Materials from the Writing Studio to carry over the task type and prompt. Search recent mainstream English reporting by topic, then select a story to automatically read the publisher’s accessible article and generate a study card. If the public body cannot be retrieved, the card identifies the headline and available feed summary as its basis. Study cards include bilingual sentences, reusable expressions, reasoning and limitations. Save cards to local SQLite and organize them with categories, tags, and personal notes. The built-in example needs no API key.

## Data and scoring

The API key is kept in page memory and cleared on reload. It travels to the local backend and then to the chosen provider as a request credential. The app does not store or log it. Model names and the endpoint can be kept in browser settings. A pending draft can temporarily remain in the browser until SQLite sync succeeds. Reports and source snapshots are stored in `data/lab.sqlite3`. Cloud providers receive the source material they need for inference.

This independent learning tool estimates single-task performance using the [IELTS writing criteria](https://ielts.org/cdn/Guides/ielts-writing-band-descriptors.pdf). Estimates are for practice.

[MIT license](LICENSE). Demo materials were written for this project.
