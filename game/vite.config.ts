import { defineConfig } from 'vite'

export default defineConfig({
  build: {
    // The WebGL engine is required at the title screen and served locally.
    rolldownOptions: {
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
