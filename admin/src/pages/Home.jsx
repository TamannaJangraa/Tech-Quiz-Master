import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useUser } from '@clerk/react';
import Navbar from '../components/navbar.jsx';
import Hero from '../components/hero.jsx';

const ADMIN_USER_ID = 'user_3GzMxeTh7XrwPpPOEL0ybOpvvYN';

const Home = () => {
  const { isLoaded, isSignedIn, user } = useUser();
  const navigate = useNavigate();

  // Signed-in admins should never sit on the "please authenticate" landing
  // page — send them straight to the dashboard. Non-admins see the notice.
  useEffect(() => {
    if (isLoaded && isSignedIn && user?.id === ADMIN_USER_ID) {
      navigate('/dashboard', { replace: true });
    }
  }, [isLoaded, isSignedIn, user, navigate]);

  // While Clerk resolves the session, show a neutral loading state instead of
  // flashing the "Please authenticate to continue" prompt.
  if (!isLoaded) {
    return (
      <div>
        <Navbar />
        <div className="flex min-h-[70vh] items-center justify-center">
          <div className="h-11 w-11 animate-spin rounded-full border-4 border-indigo-100 border-t-indigo-600" />
        </div>
      </div>
    );
  }

  // Signed in but not an admin — clear, non-looping message.
  if (isSignedIn && user?.id !== ADMIN_USER_ID) {
    return (
      <div>
        <Navbar />
        <div className="flex min-h-[70vh] items-center justify-center bg-gray-50 px-4 text-center">
          <div>
            <h1 className="mb-3 text-3xl font-bold text-red-600">
              Access Denied 🚫
            </h1>
            <p className="mb-5 text-gray-600">
              You do not have permission to access the Admin Panel.
            </p>
            <button
              onClick={() => navigate('/')}
              className="rounded-lg bg-indigo-600 px-5 py-2 text-white hover:bg-indigo-700"
            >
              Go Back
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <Navbar />
      <Hero />
    </div>
  );
};

export default Home;
