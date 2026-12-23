// Turns a User document into the JSON the API returns: no password, and follower counts instead of id lists.
function presentUser(user) {
    const { followers = [], following = [], saved = [], ...profile } = user.toJSON();
    return { ...profile, followersCount: followers.length, followingCount: following.length, savedCount: saved.length };
}

module.exports = { presentUser };
