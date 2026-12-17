# DZIF Core Dataset Explorer

Exploration tool for the German Center for Infection Research (DZIF). Search criteria and charts are based on the
data elements of the [DZIF core dataset](https://mdm.mi.uni-heidelberg.de/46192/latest) in the MDM portal.

---

To make the data of the DZIF, and of the German Centers for Health Research (DZG) in general, more FAIR, a core
dataset was defined. Wherever possible, every study and research question should collect its data with this core
dataset in mind.

The explorer adds the "findable" part: it shows which study holds which standardized data. This makes it easier to
reuse existing data and to answer new research questions with it.

## Architecture

The explorer is built with [samply/lens](https://github.com/samply/lens) and uses YAASB as its backend. YAASB is
configured with the [`yaasb_config.json`](yaasb_config.json) in this repository.

Planned:

- The DZIF header integrated into the page.
- Separate test and production environments.

---

## Environment

| Variable             | Description                         |
| -------------------- | ----------------------------------- |
| `PUBLIC_BACKEND_URL` | URL of the backend for all requests |

## Quickstart

Start a development server:

```bash
npm run dev

# or start the server and open the app in a new browser tab
npm run dev -- --open
```

Create a production build:

```bash
npm run build
```

Preview the production build with `npm run preview`.

---

_Made with ♥ using [samply/lens-core](https://github.com/samply/lens)_
