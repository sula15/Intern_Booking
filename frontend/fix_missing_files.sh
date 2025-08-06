#!/bin/bash

# Navigate to frontend directory
cd frontend

echo "🔧 Checking and fixing missing files..."

# Create src/App.tsx if missing
if [ ! -f "src/App.tsx" ]; then
    echo "📄 Creating src/App.tsx..."
    cat > src/App.tsx << 'EOF'
import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import Login from './pages/auth/Login';
import Register from './pages/auth/Register';
import InternDashboard from './pages/intern/Dashboard';
import AdminDashboard from './pages/admin/Dashboard';
import ProtectedRoute from './components/common/ProtectedRoute';
import './App.css';

function App() {
  return (
    <AuthProvider>
      <Router>
        <div className="App">
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route
              path="/"
              element={
                <ProtectedRoute>
                  <Navigate to="/dashboard" replace />
                </ProtectedRoute>
              }
            />
            <Route
              path="/dashboard"
              element={
                <ProtectedRoute>
                  <InternDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin"
              element={
                <ProtectedRoute adminOnly>
                  <AdminDashboard />
                </ProtectedRoute>
              }
            />
          </Routes>
        </div>
      </Router>
    </AuthProvider>
  );
}

export default App;
EOF
    echo "✅ Created src/App.tsx"
fi

# Create src/react-app-env.d.ts if missing
if [ ! -f "src/react-app-env.d.ts" ]; then
    echo "📄 Creating src/react-app-env.d.ts..."
    cat > src/react-app-env.d.ts << 'EOF'
/// <reference types="react-scripts" />
EOF
    echo "✅ Created src/react-app-env.d.ts"
fi

# Create tsconfig.json if missing
if [ ! -f "tsconfig.json" ]; then
    echo "📄 Creating tsconfig.json..."
    cat > tsconfig.json << 'EOF'
{
  "compilerOptions": {
    "target": "es5",
    "lib": [
      "dom",
      "dom.iterable",
      "es6"
    ],
    "allowJs": true,
    "skipLibCheck": true,
    "esModuleInterop": true,
    "allowSyntheticDefaultImports": true,
    "strict": true,
    "forceConsistentCasingInFileNames": true,
    "noFallthroughCasesInSwitch": true,
    "module": "esnext",
    "moduleResolution": "node",
    "resolveJsonModule": true,
    "isolatedModules": true,
    "noEmit": true,
    "jsx": "react-jsx"
  },
  "include": [
    "src"
  ]
}
EOF
    echo "✅ Created tsconfig.json"
fi

# Ensure all directories exist
mkdir -p src/components/common
mkdir -p src/pages/auth
mkdir -p src/pages/intern
mkdir -p src/pages/admin
mkdir -p src/context
mkdir -p src/services
mkdir -p src/types

echo "📁 All directories ensured"

# Check if key files exist and create them if missing
files_to_check=(
    "src/index.tsx"
    "src/context/AuthContext.tsx"
    "src/components/common/ProtectedRoute.tsx"
    "src/pages/auth/Login.tsx"
    "src/pages/auth/Register.tsx"
    "src/pages/intern/Dashboard.tsx"
    "src/pages/admin/Dashboard.tsx"
    "src/services/api.ts"
    "src/types/index.ts"
)

for file in "${files_to_check[@]}"; do
    if [ ! -f "$file" ]; then
        echo "⚠️  Missing file: $file"
        echo "Please run the full frontend setup script again"
    else
        echo "✅ Found: $file"
    fi
done

echo ""
echo "🔍 Checking package.json dependencies..."
if ! grep -q "react-router-dom" package.json; then
    echo "📦 Installing missing dependencies..."
    npm install react-router-dom@^6.10.0 @types/react-router-dom
fi

echo ""
echo "✅ Fix complete! Try running 'npm start' again."