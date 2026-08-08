# Host-provided persistence

The online editor normally opens and saves local `.vZome` files. An embedding or self-hosting
application can optionally provide remote persistence by defining
`globalThis.vZomePersistenceProvider` before loading `modules/vzome.js`.

```html
<script>
  globalThis.vZomePersistenceProvider = {
    async load() {
      return {
        name: 'example.vZome',
        contents: '<vZome>...</vZome>',
        mimeType: 'application/vnd.vzome+xml',
        readOnly: false,
      };
    },

    async save({ name, contents, mimeType, thumbnail }) {
      // Persist the complete vZome XML and the optional rendered Blob.
      return { name };
    },
  };
</script>
<script type="module" src="/modules/vzome.js"></script>
```

## Provider contract

Both methods are optional:

- `load()` takes precedence over the legacy `?design=` URL. It may return `undefined` to start a
  new golden-field design. Otherwise it returns a file name, complete vZome XML text, an optional
  MIME type, and an optional `readOnly` flag.
- `save()` receives the complete current vZome XML and an optional image Blob captured from the
  current camera. It may return a different file name when the host renamed the design.

When `save()` is present, the normal Save command and Ctrl/Cmd+S use the provider. Save As remains
a local file export. A successful remote save clears the editor's changed state. A rejected
provider promise is shown through the editor's normal problem reporting.

Hosts should keep authentication, revision conflict handling, and remote API details inside their
provider implementation. The vZome editor deliberately does not prescribe a transport or storage
service.
