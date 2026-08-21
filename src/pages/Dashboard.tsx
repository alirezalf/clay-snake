import SnakeGame from "@/components/SnakeGame";
import { useAuth } from "@/hooks/use-auth";
import { LogOut, Gamepad2 } from "lucide-react";
import { useNavigate } from "react-router";
import { Button } from "@/components/ui/button";

export default function Dashboard() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();

  const handleSignOut = async () => {
    await signOut();
    navigate("/");
  };

  return (
    <main className="min-h-screen bg-background px-4 py-8 text-foreground">
      <div className="mx-auto flex w-full max-w-2xl flex-col items-center gap-6">
        <header className="flex w-full items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="clay-flat bg-primary/12 size-10 rounded-xl flex items-center justify-center">
              <Gamepad2 className="size-5 text-primary" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight">
                Snake Game
              </h1>
              {user?.name && (
                <p className="text-xs text-muted-foreground">
                  Playing as {user.name}
                </p>
              )}
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="clay-flat cursor-pointer gap-2"
            onClick={handleSignOut}
          >
            <LogOut className="size-3.5" />
            Sign out
          </Button>
        </header>

        <SnakeGame />
      </div>
    </main>
  );
}
