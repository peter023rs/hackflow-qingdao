import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

export default defineConfig({
  build: {
    // The WebGL engine is required at the title screen and served locally.
    rolldownOptions: {
      input: {
        vault: fileURLToPath(new URL('index.html', import.meta.url)),
        guide: fileURLToPath(new URL('guide.html', import.meta.url)),
        venue: fileURLToPath(new URL('venue.html', import.meta.url)),
      },
      output: {
        codeSplitting: {
          groups: [
            { name: 'three-core', test: /three\.core\.js/ },
            { name: 'three-renderer', test: /three\.module\.js/ },
          ],
        },
      },
    },
  },
})
