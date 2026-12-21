LedgerWise — AI-Powered Personal Finance & Purchase Decision App

LedgerWise is a personal finance web application designed to help users track everyday cash flow, evaluate whether a purchase is truly worth buying using financial opportunity-cost logic, and forecast long-term wealth growth.

Key Features & Analytical Logic

• Dashboard (Cash Flow Overview): Tracks monthly income, expenses, investments, and net savings at a glance, with support for multi-currency formatting (INR ₹, USD $, EUR €, GBP £).
• Expenses & Income Ledger: Log transactions with payment methods and verdicts, filter or search by category, and export structured data to CSV for external analysis in Excel or Power BI.
• AI Purchase Advisor (Decision Engine): Evaluates potential purchases before you buy using three inputs:
	• Cost-per-Use: Divides item price by expected usage frequency to measure real utility.
	• 5-Year Opportunity Cost: Calculates the compounded future value of the purchase amount if invested instead.
	• AI Verdict: Uses the Gemini API to weigh financial metrics against user context and return a practical Buy or Skip recommendation.
• Investments & Forecast: Tracks investment buckets, runs a weekly spending audit, and includes an interactive compounding growth calculator.
• Private User Accounts: Uses Google Sign-In with Firebase security rules so each user's financial data remains isolated and private to their account.

* Architecture & Tech Stack

• Frontend: React, TypeScript, Tailwind CSS, Vite
• Backend & Security: Node.js, Express (server.ts), Vercel Serverless API (keeps API keys secure on the server side)
• Database & Auth: Firebase Authentication & Cloud Firestore (firestore.rules)
• AI Integration: Google Gemini API (server-side purchase evaluations and weekly spending feedback)

How to Run Locally

1. Clone the repository:bash
 ## git clone https://github.com/durlavpoddar202421-art/Expense-tracker-app.git
cd Expense-tracker-app
Use code with caution.
2. Install dependencies:bash
## npm install
Use code with caution.
3. Set up environment variables:
## Create a .env file in the root directory based on .env.example and add your keys:env
## GEMINI_API_KEY=your_gemini_api_key
Use code with caution.
4. Start the development server:bash
## npm run dev
Use code with caution.
