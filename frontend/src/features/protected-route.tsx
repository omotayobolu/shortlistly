import Loading from "@/components/loading";
import { isApiUnreachable } from "@/lib/api-error";
import { axiosInstance } from "@/lib/axios-instance";
import { clearUser, selectUser, setUser } from "@/store/userSlice";
import { useEffect, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Navigate, Outlet } from "react-router";

const ProtectedRoute = () => {
  const dispatch = useDispatch();
  const user = useSelector(selectUser);
  // Login and signup already store the session user. Skip a second /auth/me
  // and the full-page loader when that user is already in the store.
  const sessionKnown = useRef(Boolean(user?.id));
  const [loading, setLoading] = useState(!sessionKnown.current);
  const [apiUnreachable, setApiUnreachable] = useState(false);

  useEffect(() => {
    if (sessionKnown.current) return;

    let active = true;
    axiosInstance
      .get("/auth/me")
      .then((res) => {
        if (!active) return;
        dispatch(setUser(res.data.user));
      })
      .catch((error) => {
        if (!active) return;
        console.error("Error during authentication check:", error);
        dispatch(clearUser());
        if (isApiUnreachable(error)) setApiUnreachable(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [dispatch]);

  if (loading) {
    return <Loading />;
  }

  if (!user?.id) {
    return (
      <Navigate
        to="/login"
        replace
        state={apiUnreachable ? { apiUnreachable: true } : undefined}
      />
    );
  }

  return <Outlet />;
};

export default ProtectedRoute;
