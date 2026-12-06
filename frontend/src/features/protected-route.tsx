import Loading from "@/components/loading";
import { isApiUnreachable } from "@/lib/api-error";
import { axiosInstance } from "@/lib/axios-instance";
import { clearUser, selectUser, setUser } from "@/store/userSlice";
import { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Navigate, Outlet } from "react-router";

const ProtectedRoute = () => {
  const dispatch = useDispatch();
  const user = useSelector(selectUser);
  const [loading, setLoading] = useState(true);
  const [apiUnreachable, setApiUnreachable] = useState(false);

  useEffect(() => {
    axiosInstance
      .get("/auth/me")
      .then((res) => {
        dispatch(setUser(res.data.user));
      })
      .catch((error) => {
        console.error("Error during authentication check:", error);
        dispatch(clearUser());
        if (isApiUnreachable(error)) setApiUnreachable(true);
      })
      .finally(() => setLoading(false));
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
