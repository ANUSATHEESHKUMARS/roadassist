import React from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface ErrorBoundaryProps {
    children: React.ReactNode;
}

interface ErrorBoundaryState {
    hasError: boolean;
    errorMessage: string;
}

export class ErrorBoundary extends React.Component<
    ErrorBoundaryProps,
    ErrorBoundaryState
> {
    constructor(props: ErrorBoundaryProps) {
        super(props);
        this.state = { hasError: false, errorMessage: "" };
    }

    static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
        return {
            hasError: true,
            errorMessage:
                error instanceof Error
                    ? error.message
                    : "An unexpected rendering error occurred.",
        };
    }

    override componentDidCatch(error: unknown) {
        console.error("UI ErrorBoundary caught error:", error);
    }

    handleReset = () => {
        this.setState({ hasError: false, errorMessage: "" });
    };

    override render() {
        if (this.state.hasError) {
            return (
                <div className="flex min-h-screen items-center justify-center bg-background p-6 text-foreground">
                    <Card className="w-full max-w-md border-destructive/30">
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2 text-base text-destructive">
                                <AlertTriangle className="size-5 shrink-0" />
                                Unable to display this screen
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-4 text-xs">
                            <p className="text-muted-foreground">
                                {this.state.errorMessage ||
                                    "Something went wrong while rendering this view."}
                            </p>
                            <div className="flex flex-wrap gap-2">
                                <Button
                                    type="button"
                                    size="sm"
                                    onClick={this.handleReset}
                                    className="gap-1.5"
                                >
                                    <RefreshCw className="size-3.5" />
                                    Try Again
                                </Button>
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() => window.location.reload()}
                                >
                                    Reload Page
                                </Button>
                            </div>
                        </CardContent>
                    </Card>
                </div>
            );
        }

        return this.props.children;
    }
}

