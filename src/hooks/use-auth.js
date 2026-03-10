import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";

async function fetchUser() {
  const response = await fetch("/api/auth/user", { credentials: "include" });
  if (response.status === 401) return null;
  if (!response.ok) throw new Error(`${response.status}: ${response.statusText}`);
  return response.json();
}

async function postJson(url, body) {
  const response = await fetch(url, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.message || `${response.status}`);
  return data;
}

export function useAuth() {
  const queryClient = useQueryClient();

  const { data: user, isLoading } = useQuery({
    queryKey: ["/api/auth/user"],
    queryFn: fetchUser,
    retry: false,
    staleTime: 1000 * 60 * 5,
  });

  const loginMutation = useMutation({
    mutationFn: ({ email, password }) => postJson("/api/auth/login", { email, password }),
    onSuccess: (data) => { queryClient.setQueryData(["/api/auth/user"], data); },
  });

  const registerMutation = useMutation({
    mutationFn: ({ email, password, firstName }) => postJson("/api/auth/register", { email, password, firstName }),
    onSuccess: (data) => { queryClient.setQueryData(["/api/auth/user"], data); },
  });

  const logoutMutation = useMutation({
    mutationFn: () => postJson("/api/auth/logout", {}),
    onSuccess: () => { queryClient.setQueryData(["/api/auth/user"], null); },
  });

  return {
    user,
    isLoading,
    isAuthenticated: !!user,
    login: loginMutation.mutate,
    loginLoading: loginMutation.isPending,
    loginError: loginMutation.error?.message || null,
    register: registerMutation.mutate,
    registerLoading: registerMutation.isPending,
    registerError: registerMutation.error?.message || null,
    logout: logoutMutation.mutate,
  };
}
