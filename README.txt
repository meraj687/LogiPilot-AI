LogiPilot AI - Express to FastAPI integration files

Copy these files into the matching locations in your existing project:

1. frontend/src/App.tsx
2. backend/src/server.ts
3. backend/src/routes/aiRoutes.ts (new file)

Environment settings:
- Add AI_SERVICE_URL=http://127.0.0.1:8000 to your existing backend/.env
- Add VITE_API_URL=http://localhost:5000/api to frontend/.env

Do not replace your real backend/.env with the example file. Keep its existing
MONGODB_URI and other credentials private and unchanged.

After copying the files, run npm run build in backend and frontend.
Then start Express, FastAPI, and Vite in separate terminals and test the AI Agent.