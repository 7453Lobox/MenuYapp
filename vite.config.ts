import tailwindcss from '@tailwindcss/vite';
import {tanstackStart} from '@tanstack/react-start/plugin/vite';
import {nitro} from 'nitro/vite';
import react from '@vitejs/plugin-react';
import tsconfigPaths from 'vite-tsconfig-paths';
import {defineConfig} from 'vite';
export default defineConfig({plugins:[tailwindcss(),tsconfigPaths(),tanstackStart({server:{entry:'server'}}),react(),nitro({preset:'node'})]});
