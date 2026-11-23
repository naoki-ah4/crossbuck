export const serverOnlyMarker = "SERVER_ONLY_USERS_MODULE";

export const findUserName = async (id: string) => `${serverOnlyMarker}:${id}`.split(":")[1];
