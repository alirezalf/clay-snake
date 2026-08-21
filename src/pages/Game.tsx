import SnakeGame from "@/components/SnakeGame";
import { Gamepad2, LogIn } from "lucide-react";
import { useNavigate } from "react-router";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/use-auth";

export default function Game() {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();

  return (
    <main className="min-h-screen bg-background px-4 py-8 text-foreground">
      <div className="mx-auto flex w-full max-w-2xl flex-col items-center gap-6">
        <header className="flex w-full items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="clay-flat bg-primary/12 size-10 rounded-xl flex items-center justify-center">
              <Gamepad2 className="size-5 text-primary" />
            </div>
            <h1 className="text-xl font-bold tracking-tight">
              Snake Game
            </h1>
          </div>
          {isAuthenticated ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="clay-flat cursor-pointer gap-2"
              onClick={() => navigate("/dashboard")}
            >
              My Dashboard
            </Button>
          ) : (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="clay-flat cursor-pointer gap-2"
              onClick={() => navigate("/auth?returnTo=/game")}
            >
              <LogIn className="size-3.5" />
              Sign in
            </Button>
          )}
        </header>

        <SnakeGame />
      </div>
    </main>
  );
}
