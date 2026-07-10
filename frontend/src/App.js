import "@/App.css";
import { BrowserRouter, Routes, Route, useLocation } from "react-router-dom";
import { Toaster } from "sonner";

import { AuthProvider, useAuth } from "@/context/AuthContext";
import Nav from "@/components/Nav";
import ProtectedRoute from "@/components/ProtectedRoute";

import Login from "@/pages/Login";
import Register from "@/pages/Register";
import Feed from "@/pages/Feed";
import Explore from "@/pages/Explore";
import Profile from "@/pages/Profile";
import UserList from "@/pages/UserList";
import Settings from "@/pages/Settings";
import Create from "@/pages/Create";
import CreateStory from "@/pages/CreateStory";
import PostDetail from "@/pages/PostDetail";
import { ChatInbox, ChatRoom } from "@/pages/Chat";

function Shell({ children }) {
  const { user } = useAuth();
  const location = useLocation();
  const hideNav = ["/login", "/register"].includes(location.pathname);
  if (hideNav || user === false) {
    // Landing routes render standalone
    return <div className="min-h-screen">{children}</div>;
  }
  return (
    <div className="min-h-screen">
      <Nav />
      <main className="md:pl-64 pb-16 md:pb-0">{children}</main>
    </div>
  );
}

function AppRoutes() {
  return (
    <Shell>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />

        <Route
          path="/"
          element={
            <ProtectedRoute>
              <Feed />
            </ProtectedRoute>
          }
        />
        <Route path="/explore" element={<Explore />} />
        <Route path="/u/:username" element={<Profile />} />
        <Route path="/u/:username/followers" element={<UserList mode="followers" />} />
        <Route path="/u/:username/following" element={<UserList mode="following" />} />
        <Route path="/p/:id" element={<PostDetail />} />
        <Route
          path="/create"
          element={
            <ProtectedRoute>
              <Create />
            </ProtectedRoute>
          }
        />
        <Route
          path="/stories/new"
          element={
            <ProtectedRoute>
              <CreateStory />
            </ProtectedRoute>
          }
        />
        <Route
          path="/chat"
          element={
            <ProtectedRoute>
              <ChatInbox />
            </ProtectedRoute>
          }
        />
        <Route
          path="/chat/:conversationId"
          element={
            <ProtectedRoute>
              <ChatRoom />
            </ProtectedRoute>
          }
        />
        <Route
          path="/settings"
          element={
            <ProtectedRoute>
              <Settings />
            </ProtectedRoute>
          }
        />
      </Routes>
    </Shell>
  );
}

function App() {
  return (
    <div className="App">
      <BrowserRouter>
        <AuthProvider>
          <AppRoutes />
          <Toaster
            position="bottom-right"
            toastOptions={{
              className:
                "!rounded-none !border !border-foreground !bg-background !text-foreground !font-mono !text-xs !uppercase !tracking-widest",
            }}
          />
        </AuthProvider>
      </BrowserRouter>
    </div>
  );
}

export default App;
