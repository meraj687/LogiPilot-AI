# LogiPilot AI

An AI-powered logistics operations dashboard starter project.

## Stack
- React + TypeScript + Vite
- Node.js + Express + TypeScript
- MongoDB Atlas (configured in `.env`, connection added in the next development step)
- Ollama (configured in `.env`, AI integration added in a later step)

## Requirements
- Node.js 22 LTS or newer
- npm
- Ollama (optional for this initial dashboard)
- Git (optional)

## Run on Windows

### 1. Backend
Open a terminal in this folder:

```powershell
cd backend
Copy-Item .env.example .env
npm install
npm run dev
```

Backend: http://localhost:5000  
Health check: http://localhost:5000/api/health

### 2. Frontend
Open a second terminal in the project folder:

```powershell
cd frontend
npm install
npm run dev
```

Frontend: http://localhost:5173

Click the API status button in the dashboard to test the backend connection.

## Environment
The backend `.env` file is created from `.env.example`. MongoDB URI is intentionally blank until the database integration step. Never commit your `.env` file or expose database credentials.

## Current scope
This ZIP contains the initial runnable frontend and backend scaffold. Dashboard shipment values are sample/demo values; MongoDB persistence and the Ollama/LangGraph agent will be implemented in subsequent steps.
