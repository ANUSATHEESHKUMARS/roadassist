import axios from "axios"

export const getApiErrorMessage = (error : unknown): string =>{
    if(axios.isAxiosError(error)){
        return (
            error.response?.data?.message || "something went wrong. Please try again."
        )
    }
    return "Something went wrong. Please try again."
}

export const getApiErrorCode = (error: unknown): string | undefined => {
    if (axios.isAxiosError(error)) {
        const code = (error.response?.data as { code?: unknown } | undefined)?.code
        return typeof code === "string" ? code : undefined
    }
    return undefined
}